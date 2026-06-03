defmodule AvatarBackend.Test.FailingCloudTasks do
  @behaviour AvatarBackend.CloudTasks

  @impl true
  def enqueue(_job), do: {:error, :forced_failure}

  @impl true
  def cancel(_task_name), do: :ok
end

defmodule AvatarBackend.Test.FailingBatchStore do
  @behaviour AvatarBackend.Batches.Store

  @impl true
  def create_batch(_batch, _jobs), do: {:error, :store_unavailable}

  @impl true
  def get_batch(_batch_id), do: :error

  @impl true
  def get_job(_job_id), do: :error

  @impl true
  def list_recoverable_batches, do: []

  @impl true
  def list_jobs(_batch_id), do: []

  @impl true
  def update_batch(_batch_id, _attrs), do: {:error, :store_unavailable}

  @impl true
  def update_job(_job_id, _attrs), do: {:error, :store_unavailable}
end

defmodule AvatarBackend.Test.ProceduralPromptPlanner do
  @behaviour AvatarBackend.PromptPlanner

  @impl true
  def generate(%{count: count, recipe: recipe}) do
    brief = Map.get(recipe, "brief") || Map.get(recipe, :brief) || "avatar"
    tier = Map.get(recipe, "tier") || Map.get(recipe, :tier)
    parent_style_id = Map.get(recipe, "parentStyleId") || Map.get(recipe, :parent_style_id)

    suffix =
      [
        if(tier, do: "tier #{tier}"),
        if(parent_style_id not in [nil, ""], do: "parent #{parent_style_id}")
      ]
      |> Enum.reject(&is_nil/1)
      |> Enum.join(", ")

    prompts =
      Enum.map(1..count, fn index ->
        base =
          "#{brief} procedural prompt #{index}, unique composition #{index}, distinct lighting #{index}"

        if suffix == "" do
          base
        else
          "#{base}, #{suffix}"
        end
      end)

    {:ok, prompts}
  end
end

defmodule AvatarBackend.Test.DuplicatePromptPlanner do
  @behaviour AvatarBackend.PromptPlanner

  @impl true
  def generate(%{count: count}) do
    {:ok, List.duplicate("duplicate procedural prompt", count)}
  end
end

defmodule AvatarBackend.BatchesTest do
  # async: false — exercises the global Scheduler/Store singletons and app env.
  use ExUnit.Case, async: false

  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.Batch
  alias AvatarBackend.Events

  setup do
    reset_batch_system()
    Application.put_env(:avatar_backend, :cloud_tasks_test_pid, self())
    on_exit(fn -> Application.delete_env(:avatar_backend, :cloud_tasks_test_pid) end)
    :ok
  end

  defp specs(n), do: for(i <- 1..n, do: %{"prompt" => "avatar #{i}"})

  defp uid, do: "user-#{System.unique_integer([:positive])}"

  defp receive_enqueued(uid, count) do
    for _ <- 1..count do
      assert_receive {:cloud_task_enqueued, %{user_id: ^uid} = job}, 1_000
      job
    end
  end

  defp stop_orchestrator(batch_id) do
    [{pid, _}] = Registry.lookup(AvatarBackend.Batches.Registry, batch_id)
    ref = Process.monitor(pid)
    GenServer.stop(pid)
    assert_receive {:DOWN, ^ref, :process, ^pid, _reason}, 1_000
  end

  defp wait_for_orchestrator(batch_id, attempts \\ 20)
  defp wait_for_orchestrator(_batch_id, 0), do: flunk("orchestrator did not recover")

  defp wait_for_orchestrator(batch_id, attempts) do
    case Registry.lookup(AvatarBackend.Batches.Registry, batch_id) do
      [{pid, _}] when is_pid(pid) ->
        pid

      _ ->
        Process.sleep(25)
        wait_for_orchestrator(batch_id, attempts - 1)
    end
  end

  defp reset_batch_system do
    if Process.whereis(AvatarBackend.Batches.OrchestratorSupervisor) do
      AvatarBackend.Batches.OrchestratorSupervisor
      |> DynamicSupervisor.which_children()
      |> Enum.each(fn
        {_, pid, _, _} when is_pid(pid) ->
          DynamicSupervisor.terminate_child(AvatarBackend.Batches.OrchestratorSupervisor, pid)

        _child ->
          :ok
      end)
    end

    if Process.whereis(AvatarBackend.Batches.Scheduler) do
      AvatarBackend.Batches.Scheduler.reset()
    end

    if Process.whereis(AvatarBackend.Batches.Store.InMemory) do
      AvatarBackend.Batches.Store.InMemory.reset()
    end
  end

  defp use_prompt_planner(impl) do
    original = Application.get_env(:avatar_backend, AvatarBackend.PromptPlanner, [])

    Application.put_env(
      :avatar_backend,
      AvatarBackend.PromptPlanner,
      Keyword.put(original, :impl, impl)
    )

    on_exit(fn -> Application.put_env(:avatar_backend, AvatarBackend.PromptPlanner, original) end)
  end

  defp assert_batch(batch_id, predicate, attempts \\ 20)

  defp assert_batch(batch_id, _predicate, 0),
    do: flunk("batch #{batch_id} did not reach expected state")

  defp assert_batch(batch_id, predicate, attempts) do
    {:ok, batch} = Batches.get_batch(batch_id)

    if predicate.(batch) do
      batch
    else
      Process.sleep(25)
      assert_batch(batch_id, predicate, attempts - 1)
    end
  end

  test "creates a batch, persists it, and starts running" do
    u = uid()
    Events.subscribe(Events.user_topic(u))

    assert {:ok, %Batch{} = batch} = Batches.create_batch(u, specs(3))
    assert batch.total_jobs == 3
    assert {:ok, stored} = Batches.get_batch(batch.id)
    assert stored.user_id == u

    assert_receive %Phoenix.Socket.Broadcast{event: "batch_started"}, 1_000
  end

  test "create_batch returns durable store errors without crashing" do
    original_config = Application.get_env(:avatar_backend, AvatarBackend.Batches)

    Application.put_env(
      :avatar_backend,
      AvatarBackend.Batches,
      Keyword.put(original_config, :store, AvatarBackend.Test.FailingBatchStore)
    )

    on_exit(fn ->
      Application.put_env(:avatar_backend, AvatarBackend.Batches, original_config)
    end)

    assert {:error, :store_unavailable} = Batches.create_batch(uid(), specs(1))
    refute_receive {:cloud_task_enqueued, _job}, 200
  end

  test "enforces the per-user concurrency limit and drains as jobs finish" do
    u = uid()
    {:ok, batch} = Batches.create_batch(u, specs(8))

    # Per-user limit is 5 in test config: only 5 dispatch immediately.
    jobs = receive_enqueued(u, 5)
    refute_receive {:cloud_task_enqueued, %{user_id: ^u}}, 200

    # Completing one frees a slot, which dispatches the 6th queued job.
    first = hd(jobs)
    assert {:ok, _} = Batches.report(first.id, :completed, %{"imageUrl" => "https://img/1.png"})
    assert [_sixth] = receive_enqueued(u, 1)

    assert {:ok, b} = Batches.get_batch(batch.id)
    assert b.completed_jobs == 1
  end

  test "dispatch failures fail jobs without leaking scheduler slots" do
    original_config = Application.get_env(:avatar_backend, AvatarBackend.Batches)

    Application.put_env(
      :avatar_backend,
      AvatarBackend.Batches,
      Keyword.put(original_config, :cloud_tasks, AvatarBackend.Test.FailingCloudTasks)
    )

    on_exit(fn ->
      Application.put_env(:avatar_backend, AvatarBackend.Batches, original_config)
    end)

    u = uid()
    {:ok, batch} = Batches.create_batch(u, specs(2))

    assert_batch(batch.id, fn stored ->
      stored.status == :failed and stored.failed_jobs == 2
    end)

    stats = AvatarBackend.Batches.Scheduler.stats()
    assert stats.global == 0
    assert stats.queued == 0
    refute_receive {:cloud_task_enqueued, %{user_id: ^u}}, 200
  end

  test "broadcasts progress and completes the batch when all jobs succeed" do
    u = uid()
    Events.subscribe(Events.user_topic(u))

    {:ok, batch} = Batches.create_batch(u, specs(3))
    jobs = receive_enqueued(u, 3)

    Enum.each(jobs, fn job ->
      Batches.report(job.id, :completed, %{"imageUrl" => "https://img/#{job.id}.png"})
    end)

    assert_receive %Phoenix.Socket.Broadcast{event: "batch_completed", payload: payload}, 1_000
    assert payload["status"] == "completed"
    assert payload["completedJobs"] == 3
    assert payload["progress"] == 1.0

    assert {:ok, b} = Batches.get_batch(batch.id)
    assert b.status == :completed
    assert b.completed_jobs == 3
  end

  test "marks the batch failed when every job fails" do
    u = uid()
    Events.subscribe(Events.user_topic(u))

    {:ok, _batch} = Batches.create_batch(u, specs(2))
    jobs = receive_enqueued(u, 2)

    Enum.each(jobs, fn job -> Batches.report(job.id, :failed, %{"error" => "boom"}) end)

    assert_receive %Phoenix.Socket.Broadcast{event: "batch_failed", payload: payload}, 1_000
    assert payload["status"] == "failed"
    assert payload["failedJobs"] == 2
  end

  test "cancellation moves the batch to cancelled and stops pending work" do
    u = uid()
    {:ok, batch} = Batches.create_batch(u, specs(8))
    receive_enqueued(u, 5)

    assert {:ok, %Batch{} = cancelled} = Batches.cancel_batch(u, batch.id)
    assert cancelled.status == :cancelled
    assert cancelled.cancelled_jobs == 8

    assert {:ok, b} = Batches.get_batch(batch.id)
    assert b.status == :cancelled
  end

  test "cancelling a completed batch is an idempotent no-op" do
    u = uid()
    {:ok, batch} = Batches.create_batch(u, specs(1))
    [job] = receive_enqueued(u, 1)

    assert {:ok, completed} =
             Batches.report(job.id, :completed, %{"imageUrl" => "https://img/1.png"})

    assert completed.status == :completed

    assert {:ok, still_completed} = Batches.cancel_batch(u, batch.id)
    assert still_completed.status == :completed
    assert still_completed.completed_jobs == 1
    assert still_completed.cancelled_jobs == 0
  end

  test "late worker callbacks after cancellation do not resurrect the batch" do
    original_config = Application.get_env(:avatar_backend, AvatarBackend.Batches)

    Application.put_env(
      :avatar_backend,
      AvatarBackend.Batches,
      Keyword.put(original_config, :max_per_user_concurrency, 1)
    )

    on_exit(fn ->
      Application.put_env(:avatar_backend, AvatarBackend.Batches, original_config)
    end)

    AvatarBackend.Batches.Scheduler.reset()

    u = uid()
    {:ok, batch} = Batches.create_batch(u, specs(2))
    [running] = receive_enqueued(u, 1)
    assert {:ok, _} = Batches.report(running.id, :started)

    assert {:ok, cancelled} = Batches.cancel_batch(u, batch.id)
    assert cancelled.status == :cancelled
    assert cancelled.cancelled_jobs == 1
    assert AvatarBackend.Batches.Scheduler.stats().global == 1

    assert {:ok, :ignored} =
             Batches.report(running.id, :completed, %{"imageUrl" => "https://img/late.png"})

    assert {:ok, stored} = Batches.get_batch(batch.id)
    assert stored.status == :cancelled
    assert stored.completed_jobs == 0
    assert stored.cancelled_jobs == 2
    assert AvatarBackend.Batches.Scheduler.stats().global == 0
    refute_receive {:cloud_task_enqueued, %{user_id: ^u}}, 200
  end

  test "late callbacks against completed batches release restored in-flight slots" do
    u = uid()
    {:ok, batch} = Batches.create_batch(u, specs(1))
    [job] = receive_enqueued(u, 1)
    assert AvatarBackend.Batches.Scheduler.stats().global == 1

    {:ok, _} =
      AvatarBackend.Batches.store_impl().update_batch(batch.id, %{
        status: :completed,
        completed_jobs: 1
      })

    assert {:ok, :ignored} =
             Batches.report(job.id, :completed, %{"imageUrl" => "https://img/late.png"})

    assert AvatarBackend.Batches.Scheduler.stats().global == 0
    assert {:ok, stored_job} = AvatarBackend.Batches.store_impl().get_job(job.id)
    assert stored_job.status == :completed
    assert {:ok, stored_batch} = Batches.get_batch(batch.id)
    assert stored_batch.status == :completed
  end

  test "rejects empty and oversized batches" do
    u = uid()
    assert {:error, :empty_batch} = Batches.create_batch(u, [])
    too_many = Batches.max_jobs_per_batch() + 1
    assert {:error, :too_many_jobs} = Batches.create_batch(u, specs(too_many))
  end

  test "rejects invalid job specs before scheduling" do
    u = uid()

    assert {:error, :missing_prompt} = Batches.create_batch(u, [%{"prompt" => ""}])

    assert {:error, :invalid_model} =
             Batches.create_batch(u, [%{"prompt" => "a", "model" => "bad/model"}])

    assert {:error, :payload_too_large} =
             Batches.create_batch(u, [%{"prompt" => String.duplicate("a", 4_001)}])

    refute_receive {:cloud_task_enqueued, _job}, 200
  end

  test "creates a batch from a programmatic generation recipe" do
    u = uid()

    recipe = %{
      "promptTemplate" => "A {{style}} avatar of {{subject}} variant {{variant}} job {{index}}",
      "variables" => %{
        "style" => ["cinematic", "editorial"],
        "subject" => ["founder", "designer"]
      },
      "variants" => 2,
      "model" => "google/gemini-2.5-flash-image"
    }

    assert {:ok, %Batch{} = batch} = Batches.create_programmatic_batch(u, recipe)
    assert batch.total_jobs == 8

    jobs = Batches.list_jobs(batch.id)
    prompts = Enum.map(jobs, & &1.prompt)

    assert "A cinematic avatar of founder variant 1 job 1" in prompts
    assert "A editorial avatar of designer variant 2 job 8" in prompts
    assert Enum.all?(jobs, &(&1.model == "google/gemini-2.5-flash-image"))
  end

  test "creates a programmatic batch from recipe sets with defaults" do
    u = uid()

    recipe_set = %{
      "defaults" => %{"model" => "google/gemini-2.5-flash-image"},
      "recipes" => [
        %{
          "promptTemplate" => "{{role}} avatar",
          "variables" => [%{"name" => "role", "values" => ["founder", "designer"]}]
        },
        %{
          "promptTemplate" => "solo avatar variant {{variant}}",
          "variants" => 2
        }
      ]
    }

    assert {:ok, %Batch{} = batch} = Batches.create_programmatic_batch(u, recipe_set)
    assert batch.total_jobs == 4

    assert Batches.list_jobs(batch.id)
           |> Enum.all?(&(&1.model == "google/gemini-2.5-flash-image"))
  end

  test "recipe defaults merge shared variables and prompt parts" do
    u = uid()

    recipe_set = %{
      "defaults" => %{
        "model" => "google/gemini-2.5-flash-image",
        "promptPrefix" => "Studio portrait",
        "variables" => %{"quality" => ["ultra detailed"]}
      },
      "recipes" => [
        %{
          "promptParts" => ["{{role}}", "{{quality}}", "warm rim light"],
          "variables" => %{"role" => ["founder", "designer"]}
        }
      ]
    }

    assert {:ok, %Batch{} = batch} = Batches.create_programmatic_batch(u, recipe_set)
    prompts = batch.id |> Batches.list_jobs() |> Enum.map(& &1.prompt)

    assert Enum.sort(prompts) ==
             Enum.sort([
               "Studio portrait founder, ultra detailed, warm rim light",
               "Studio portrait designer, ultra detailed, warm rim light"
             ])
  end

  test "zip matrix strategy pairs variable rows instead of cartesian expansion" do
    u = uid()

    recipe = %{
      "promptTemplate" => "{{subject}} avatar in {{style}} style with {{lighting}}",
      "matrixStrategy" => "zip",
      "variables" => [
        %{"name" => "subject", "values" => ["founder", "designer"]},
        %{"name" => "style", "values" => ["cinematic", "editorial"]},
        %{"name" => "lighting", "values" => ["rim light", "softbox"]}
      ],
      "repeat" => 2
    }

    assert {:ok, %Batch{} = batch} = Batches.create_programmatic_batch(u, recipe)
    prompts = batch.id |> Batches.list_jobs() |> Enum.map(& &1.prompt)

    assert batch.total_jobs == 4

    assert Enum.sort(prompts) ==
             Enum.sort([
               "founder avatar in cinematic style with rim light",
               "founder avatar in cinematic style with rim light",
               "designer avatar in editorial style with softbox",
               "designer avatar in editorial style with softbox"
             ])
  end

  test "matrix include and exclude rows prune and add curated combinations" do
    u = uid()

    recipe = %{
      "promptTemplate" => "{{subject}} avatar in {{style}} style with {{lighting}}",
      "variables" => %{
        "subject" => ["founder", "designer"],
        "style" => ["cinematic", "editorial"],
        "lighting" => ["rim light"]
      },
      "exclude" => [
        %{"subject" => "designer", "style" => "cinematic"}
      ],
      "include" => [
        %{"subject" => "artist", "style" => "painterly", "lighting" => "north light"}
      ]
    }

    assert {:ok, %Batch{} = batch} = Batches.create_programmatic_batch(u, recipe)
    prompts = batch.id |> Batches.list_jobs() |> Enum.map(& &1.prompt)

    assert batch.total_jobs == 4

    assert Enum.sort(prompts) ==
             Enum.sort([
               "founder avatar in cinematic style with rim light",
               "founder avatar in editorial style with rim light",
               "designer avatar in editorial style with rim light",
               "artist avatar in painterly style with north light"
             ])
  end

  test "matrix object aliases variables and row controls" do
    u = uid()

    recipe = %{
      "promptTemplate" => "{{subject}} {{style}} avatar",
      "matrix" => %{
        "subject" => ["founder", "designer"],
        "style" => ["cinematic", "editorial"],
        "exclude" => [%{"subject" => "designer", "style" => "cinematic"}],
        "include" => [%{"subject" => "operator", "style" => "documentary"}]
      }
    }

    assert {:ok, %Batch{} = batch} = Batches.create_programmatic_batch(u, recipe)
    prompts = batch.id |> Batches.list_jobs() |> Enum.map(& &1.prompt)

    assert batch.total_jobs == 4

    assert Enum.sort(prompts) ==
             Enum.sort([
               "founder cinematic avatar",
               "founder editorial avatar",
               "designer editorial avatar",
               "operator documentary avatar"
             ])
  end

  test "include-only matrix recipes generate curated rows without an empty base row" do
    u = uid()

    recipe = %{
      "promptTemplate" => "{{subject}} {{style}} avatar",
      "include" => [
        %{"subject" => "founder", "style" => "cinematic"},
        %{"subject" => "designer", "style" => "editorial"}
      ]
    }

    assert {:ok, %Batch{} = batch} = Batches.create_programmatic_batch(u, recipe)
    prompts = batch.id |> Batches.list_jobs() |> Enum.map(& &1.prompt)

    assert batch.total_jobs == 2

    assert Enum.sort(prompts) ==
             Enum.sort(["founder cinematic avatar", "designer editorial avatar"])
  end

  test "procedural recipes ask the prompt planner for unique concrete prompts" do
    use_prompt_planner(AvatarBackend.Test.ProceduralPromptPlanner)
    u = uid()

    recipe = %{
      "procedural" => %{
        "count" => 3,
        "brief" => "founder avatar set",
        "style" => "cinematic editorial",
        "composition" => "distinct framing and visual flow"
      },
      "model" => "google/gemini-2.5-flash-image"
    }

    assert {:ok, %Batch{} = batch} = Batches.create_programmatic_batch(u, recipe)
    jobs = Batches.list_jobs(batch.id)
    prompts = Enum.map(jobs, & &1.prompt)

    assert batch.total_jobs == 3
    assert Enum.uniq(prompts) == prompts
    assert Enum.all?(prompts, &String.contains?(&1, "founder avatar set procedural prompt"))
    assert Enum.all?(jobs, &(&1.model == "google/gemini-2.5-flash-image"))
  end

  test "style edits wait for the base avatar and then dispatch as a collection" do
    u = uid()

    {:ok, batch} =
      Batches.create_batch(u, [
        %{
          "prompt" => "base avatar",
          "model" => "google/gemini-2.5-flash-image",
          "styleEdits" => [
            %{"id" => "neon_hair", "prompt" => "Change hair to bright neon green"},
            %{"id" => "retro_glasses", "prompt" => "Add vintage neon pink 80s sunglasses"}
          ]
        }
      ])

    assert batch.total_jobs == 3
    [base] = receive_enqueued(u, 1)
    assert base.kind == :base
    refute_receive {:cloud_task_enqueued, %{user_id: ^u}}, 200

    jobs = Batches.list_jobs(batch.id)
    waiting = Enum.filter(jobs, &(&1.status == :waiting))
    assert length(waiting) == 2
    assert Enum.all?(waiting, &(&1.parent_job_id == base.id))
    assert Enum.uniq(Enum.map(jobs, & &1.collection_id)) == [base.collection_id]

    assert {:ok, _} = Batches.report(base.id, :completed, %{"imageUrl" => "https://img/base.png"})
    edits = receive_enqueued(u, 2)

    assert Enum.sort(Enum.map(edits, & &1.style_id)) == ["neon_hair", "retro_glasses"]
    assert Enum.all?(edits, &(&1.kind == :edit))
    assert Enum.all?(edits, &(&1.reference_image == "https://img/base.png"))
    assert Enum.all?(edits, &(&1.collection_id == base.collection_id))

    Enum.each(edits, fn edit ->
      Batches.report(edit.id, :completed, %{"imageUrl" => "https://img/#{edit.style_id}.png"})
    end)

    assert_batch(batch.id, fn stored ->
      stored.status == :completed and stored.completed_jobs == 3
    end)
  end

  test "style edit recipes expand unique collection edits per avatar" do
    u = uid()

    recipe = %{
      "promptTemplate" => "{{subject}} avatar {{variant}}",
      "variables" => %{"subject" => ["founder"]},
      "styleEditRecipes" => [
        %{
          "idTemplate" => "{{finish}}_{{styleVariant}}",
          "promptTemplate" =>
            "Apply {{finish}} finish to the generated avatar while preserving identity from {{basePrompt}}",
          "variables" => %{"finish" => ["neon", "monochrome"]},
          "variants" => 2
        }
      ]
    }

    assert {:ok, batch} = Batches.create_programmatic_batch(u, recipe)
    assert batch.total_jobs == 5

    [base] = receive_enqueued(u, 1)
    refute_receive {:cloud_task_enqueued, %{user_id: ^u}}, 200

    edits =
      batch.id
      |> Batches.list_jobs()
      |> Enum.filter(&(&1.kind == :edit))

    assert length(edits) == 4

    assert Enum.sort(Enum.map(edits, & &1.style_id)) == [
             "monochrome_1",
             "monochrome_2",
             "neon_1",
             "neon_2"
           ]

    assert Enum.all?(edits, &(&1.parent_job_id == base.id))
    assert Enum.all?(edits, &String.contains?(&1.prompt, "founder avatar 1"))
    assert Enum.uniq(Enum.map([base | edits], & &1.collection_id)) == [base.collection_id]
  end

  test "procedural style edits generate automatic edit prompts per avatar" do
    use_prompt_planner(AvatarBackend.Test.ProceduralPromptPlanner)
    u = uid()

    recipe = %{
      "generatePrompts" => true,
      "count" => 2,
      "brief" => "creator avatar",
      "proceduralStyleEdits" => %{
        "count" => 2,
        "brief" => "style edit collection",
        "idPrefix" => "auto_style"
      }
    }

    assert {:ok, batch} = Batches.create_programmatic_batch(u, recipe)
    assert batch.total_jobs == 6

    receive_enqueued(u, 2)
    refute_receive {:cloud_task_enqueued, %{user_id: ^u}}, 200

    edits =
      batch.id
      |> Batches.list_jobs()
      |> Enum.filter(&(&1.kind == :edit))

    assert length(edits) == 4

    edits
    |> Enum.group_by(& &1.parent_job_id)
    |> Map.values()
    |> Enum.each(fn collection_edits ->
      assert Enum.sort(Enum.map(collection_edits, & &1.style_id)) == [
               "auto_style_t1_1_1",
               "auto_style_t1_1_2"
             ]

      assert Enum.all?(
               collection_edits,
               &String.contains?(&1.prompt, "style edit collection procedural prompt")
             )
    end)
  end

  test "collection tiers expand wide tier-1 edits and chained tier-2 edits per avatar" do
    use_prompt_planner(AvatarBackend.Test.ProceduralPromptPlanner)
    u = uid()

    recipe = %{
      "generatePrompts" => true,
      "count" => 1,
      "brief" => "creator avatar",
      "collectionTiers" => [
        %{
          "tier" => 1,
          "styleEditRecipes" => [
            %{
              "idTemplate" => "{{finish}}",
              "promptTemplate" => "Apply {{finish}} finish to {{basePrompt}}",
              "variables" => %{"finish" => ["neon", "mono"]}
            }
          ]
        },
        %{
          "tier" => 2,
          "parentTier" => 1,
          "proceduralStyleEdits" => %{
            "count" => 1,
            "brief" => "lighting variation",
            "idPrefix" => "tier2"
          }
        }
      ]
    }

    assert {:ok, batch} = Batches.create_programmatic_batch(u, recipe)
    assert batch.total_jobs == 5

    [base] = receive_enqueued(u, 1)
    refute_receive {:cloud_task_enqueued, %{user_id: ^u}}, 200

    jobs = Batches.list_jobs(batch.id)
    tier1 = Enum.filter(jobs, &(&1.kind == :edit and &1.parent_job_id == base.id))
    assert length(tier1) == 2
    assert Enum.sort(Enum.map(tier1, & &1.style_id)) == ["t1_mono", "t1_neon"]

    assert {:ok, _} =
             Batches.report(base.id, :completed, %{"imageUrl" => "https://img/base.png"})

    receive_enqueued(u, 2)

    assert {:ok, neon_job} =
             Enum.find(tier1, &(&1.style_id == "t1_neon"))
             |> then(&Batches.store_impl().get_job(&1.id))

    assert {:ok, _} = Batches.report(neon_job.id, :completed, %{"imageUrl" => "https://img/neon.png"})

    [tier2_job] = receive_enqueued(u, 1)
    assert tier2_job.parent_job_id == neon_job.id
    assert tier2_job.style_id == "tier2_t2_t1_neon_1_1"
    assert String.contains?(tier2_job.prompt, "tier 2")
    assert String.contains?(tier2_job.prompt, "parent t1_neon")
    assert tier2_job.reference_image == "https://img/neon.png"
    assert tier2_job.collection_id == base.collection_id
  end

  test "collection tiers reject invalid parent tier references" do
    u = uid()

    assert {:error, :invalid_collection_tiers} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "A {{subject}} avatar",
               "variables" => %{"subject" => ["founder"]},
               "collectionTiers" => [
                 %{"tier" => 2, "styleEdits" => [%{"id" => "late", "prompt" => "Edit"}]}
               ]
             })
  end

  test "style edit set inside collection tier expands per avatar" do
    u = uid()

    recipe = %{
      "promptTemplate" => "{{subject}} avatar",
      "variables" => %{"subject" => ["founder"]},
      "collectionTiers" => [
        %{
          "tier" => 1,
          "styleEditSet" => %{
            "recipes" => [
              %{
                "idTemplate" => "set_a",
                "promptTemplate" => "Apply set A to {{basePrompt}}"
              },
              %{
                "idTemplate" => "set_b",
                "promptTemplate" => "Apply set B to {{basePrompt}}"
              }
            ]
          }
        }
      ]
    }

    assert {:ok, batch} = Batches.create_programmatic_batch(u, recipe)
    assert batch.total_jobs == 3

    [base] = receive_enqueued(u, 1)
    edits = Enum.filter(Batches.list_jobs(batch.id), &(&1.kind == :edit))
    assert length(edits) == 2
    assert Enum.sort(Enum.map(edits, & &1.style_id)) == ["t1_set_a", "t1_set_b"]
    assert Enum.all?(edits, &(&1.parent_job_id == base.id))
  end

  test "collection tiers reject empty tier definitions" do
    u = uid()

    assert {:error, :invalid_collection_tiers} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "A {{subject}} avatar",
               "variables" => %{"subject" => ["founder"]},
               "collectionTiers" => [%{"tier" => 1}]
             })
  end

  test "collection tiers reject mixing with top-level style edits" do
    u = uid()

    assert {:error, :invalid_collection_tiers} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "A {{subject}} avatar",
               "variables" => %{"subject" => ["founder"]},
               "styleEdits" => [%{"id" => "flat", "prompt" => "Flat edit"}],
               "collectionTiers" => [
                 %{
                   "tier" => 1,
                   "styleEdits" => [%{"id" => "tiered", "prompt" => "Tier edit"}]
                 }
               ]
             })
  end

  test "collection tiers reject batches that exceed the job cap" do
    u = uid()

    assert {:error, :too_many_jobs} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "{{subject}} avatar",
               "variables" => %{"subject" => Enum.map(1..20, &Integer.to_string/1)},
               "collectionTiers" => [
                 %{
                   "tier" => 1,
                   "styleEditRecipes" => [
                     %{
                       "idTemplate" => "finish_{{finish}}",
                       "promptTemplate" => "Apply {{finish}} to {{basePrompt}}",
                       "variables" => %{"finish" => ["a", "b", "c"]}
                     }
                   ]
                 },
                 %{
                   "tier" => 2,
                   "parentTier" => 1,
                   "styleEdits" => [
                     %{"id" => "child_a", "prompt" => "Child A"},
                     %{"id" => "child_b", "prompt" => "Child B"}
                   ]
                 }
               ]
             })
  end

  test "failed tier-1 edit only fails its tier-2 children" do
    u = uid()

    {:ok, batch} =
      Batches.create_batch(u, [
        %{
          "prompt" => "base avatar",
          "styleEdits" => [
            %{"id" => "t1_neon", "prompt" => "Neon finish"},
            %{"id" => "t1_mono", "prompt" => "Mono finish"},
            %{"id" => "t2_neon_light", "prompt" => "Neon lighting", "parentStyleId" => "t1_neon"},
            %{"id" => "t2_mono_light", "prompt" => "Mono lighting", "parentStyleId" => "t1_mono"}
          ]
        }
      ])

    [base] = receive_enqueued(u, 1)
    assert {:ok, _} = Batches.report(base.id, :completed, %{"imageUrl" => "https://img/base.png"})

    receive_enqueued(u, 2)

    jobs = Batches.list_jobs(batch.id)
    neon_job = Enum.find(jobs, &(&1.style_id == "t1_neon"))
    mono_job = Enum.find(jobs, &(&1.style_id == "t1_mono"))
    neon_child = Enum.find(jobs, &(&1.style_id == "t2_neon_light"))
    mono_child = Enum.find(jobs, &(&1.style_id == "t2_mono_light"))

    assert neon_child.parent_job_id == neon_job.id
    assert mono_child.parent_job_id == mono_job.id

    assert {:ok, _} =
             Batches.report(neon_job.id, :failed, %{"error" => "tier-1 neon failed"})

    jobs = Batches.list_jobs(batch.id)
    neon_child = Enum.find(jobs, &(&1.style_id == "t2_neon_light"))
    mono_child = Enum.find(jobs, &(&1.style_id == "t2_mono_light"))

    assert neon_child.status == :failed
    assert mono_child.status == :waiting

    assert {:ok, _} =
             Batches.report(mono_job.id, :completed, %{"imageUrl" => "https://img/mono.png"})

    jobs = Batches.list_jobs(batch.id)
    mono_child = Enum.find(jobs, &(&1.style_id == "t2_mono_light"))

    assert mono_child.status in [:pending, :dispatched]

    [mono_child_job] = receive_enqueued(u, 1)
    assert mono_child_job.id == mono_child.id
    assert mono_child_job.reference_image == "https://img/mono.png"
  end

  test "collection tier preview includes parentStyleId for chained edits" do
    use_prompt_planner(AvatarBackend.Test.ProceduralPromptPlanner)

    recipe = %{
      "generatePrompts" => true,
      "count" => 1,
      "brief" => "creator avatar",
      "collectionTiers" => [
        %{
          "tier" => 1,
          "styleEdits" => [%{"id" => "base_style", "prompt" => "Apply chrome finish"}]
        },
        %{
          "tier" => 2,
          "parentTier" => 1,
          "styleEdits" => [
            %{"id" => "child_style", "prompt" => "Shift lighting on parent styled avatar"}
          ]
        }
      ]
    }

    assert {:ok, preview} = Batches.preview_programmatic_batch(recipe, %{}, 10)
    assert preview.total_jobs == 3

    [sample] = preview.sample_jobs
    assert length(sample.style_edits) == 2

    child =
      Enum.find(sample.style_edits, fn edit -> edit.id == "t2_child_style__t1_base_style" end)

    assert child.parent_style_id == "t1_base_style"
    assert child.tier == 2

    assert preview.collection_summary.total_edits == 2
    assert preview.collection_summary.max_tier == 2
    assert preview.collection_summary.tiers[1] == 1
    assert preview.collection_summary.tiers[2] == 1
  end

  test "collection tier jobs expose styleTier metadata" do
    u = uid()

    {:ok, batch} =
      Batches.create_programmatic_batch(u, %{
        "promptTemplate" => "{{subject}} avatar",
        "variables" => %{"subject" => ["founder"]},
        "collectionTiers" => [
          %{
            "tier" => 1,
            "styleEdits" => [%{"id" => "neon", "prompt" => "Neon finish"}]
          },
          %{
            "tier" => 2,
            "parentTier" => 1,
            "styleEdits" => [%{"id" => "light", "prompt" => "Lighting shift"}]
          }
        ]
      })

    jobs = Batches.list_jobs(batch.id)
    tier1 = Enum.find(jobs, &(&1.style_id == "t1_neon"))
    tier2 = Enum.find(jobs, &(&1.style_id == "t2_light__t1_neon"))

    assert tier1.style_tier == 1
    assert tier2.style_tier == 2
  end

  test "collection jobs assign gacha tiers from rarityFeatures and style edits" do
    u = uid()

    {:ok, batch} =
      Batches.create_batch(u, [
        %{
          "prompt" => "base avatar",
          "rarityFeatures" => %{
            "baseTier" => "ur",
            "variantTiers" => ["ssr", "r"],
            "byStyleId" => %{"clay_texture" => "sr"}
          },
          "styleEdits" => [
            %{"id" => "neon_rim", "prompt" => "Neon finish"},
            %{"id" => "clay_texture", "prompt" => "Clay finish", "gachaTier" => "sr"}
          ]
        }
      ])

    jobs = Batches.list_jobs(batch.id)
    base = Enum.find(jobs, &(&1.kind == :base))
    neon = Enum.find(jobs, &(&1.style_id == "neon_rim"))
    clay = Enum.find(jobs, &(&1.style_id == "clay_texture"))

    assert base.gacha_tier == "ur"
    assert neon.gacha_tier == "ssr"
    assert clay.gacha_tier == "sr"
  end

  test "programmatic recipes can declare rarityFeatures on variants" do
    u = uid()

    {:ok, batch} =
      Batches.create_programmatic_batch(u, %{
        "promptTemplate" => "{{subject}} avatar",
        "variables" => %{"subject" => ["founder"]},
        "rarityFeatures" => %{
          "variantTiers" => ["ssr", "r"]
        },
        "styleEdits" => [
          %{"id" => "glow", "prompt" => "soft glow"},
          %{"id" => "matte", "prompt" => "matte finish"}
        ]
      })

    edits = Batches.list_jobs(batch.id) |> Enum.filter(&(&1.kind == :edit))
    glow = Enum.find(edits, &(&1.style_id == "glow"))
    matte = Enum.find(edits, &(&1.style_id == "matte"))

    assert glow.gacha_tier == "ssr"
    assert matte.gacha_tier == "r"
  end

  test "invalid gacha tiers are rejected" do
    u = uid()

    assert {:error, :invalid_rarity_features} =
             Batches.create_batch(u, [
               %{
                 "prompt" => "base avatar",
                 "styleEdits" => [
                   %{"id" => "bad", "prompt" => "Edit", "gachaTier" => "mythic"}
                 ]
               }
             ])
  end

  test "collection tiers reject excessive depth" do
    u = uid()

    tiers =
      for tier <- 1..9 do
        %{
          "tier" => tier,
          "parentTier" => if(tier == 1, do: nil, else: tier - 1),
          "styleEdits" => [%{"id" => "tier_#{tier}", "prompt" => "Edit #{tier}"}]
        }
      end

    assert {:error, :invalid_collection_tiers} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "A {{subject}} avatar",
               "variables" => %{"subject" => ["founder"]},
               "collectionTiers" => tiers
             })
  end

  test "style edit cycles are rejected" do
    u = uid()

    assert {:error, :invalid_style_edits} =
             Batches.create_batch(u, [
               %{
                 "prompt" => "base avatar",
                 "styleEdits" => [
                   %{"id" => "a", "prompt" => "Edit A", "parentStyleId" => "b"},
                   %{"id" => "b", "prompt" => "Edit B", "parentStyleId" => "a"}
                 ]
               }
             ])
  end

  test "preview includes collectionSummary for tiered recipes" do
    recipe = %{
      "promptTemplate" => "{{subject}} avatar",
      "variables" => %{"subject" => ["founder"]},
      "collectionTiers" => [
        %{
          "tier" => 1,
          "styleEdits" => [
            %{"id" => "a", "prompt" => "Edit A"},
            %{"id" => "b", "prompt" => "Edit B"}
          ]
        }
      ]
    }

    assert {:ok, preview} = Batches.preview_programmatic_batch(recipe, %{}, 5)
    assert preview.collection_summary.total_edits == 2
    assert preview.collection_summary.tiers[1] == 2
    assert preview.collection_summary.edits_per_avatar == 2
    assert preview.collection_summary.jobs_per_avatar == 3
  end

  test "collection tiers reject non-contiguous tier numbers" do
    u = uid()

    assert {:error, :invalid_collection_tiers} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "{{subject}} avatar",
               "variables" => %{"subject" => ["founder"]},
               "collectionTiers" => [
                 %{
                   "tier" => 1,
                   "styleEdits" => [%{"id" => "a", "prompt" => "Edit A"}]
                 },
                 %{
                   "tier" => 3,
                   "parentTier" => 1,
                   "styleEdits" => [%{"id" => "b", "prompt" => "Edit B"}]
                 }
               ]
             })
  end

  test "collection tiers reject per-tier edit volume over the cap" do
    u = uid()

    edits =
      for index <- 1..51 do
        %{"id" => "edit_#{index}", "prompt" => "Edit #{index}"}
      end

    assert {:error, :invalid_collection_tiers} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "{{subject}} avatar",
               "variables" => %{"subject" => ["founder"]},
               "collectionTiers" => [%{"tier" => 1, "styleEdits" => edits}]
             })
  end

  test "style edits reject self-parent references" do
    u = uid()

    assert {:error, :invalid_style_edits} =
             Batches.create_batch(u, [
               %{
                 "prompt" => "base avatar",
                 "styleEdits" => [
                   %{"id" => "solo", "prompt" => "Edit solo", "parentStyleId" => "solo"}
                 ]
               }
             ])
  end

  test "tier-2 static edits include identity preservation anchor" do
    u = uid()

    {:ok, batch} =
      Batches.create_programmatic_batch(u, %{
        "promptTemplate" => "{{subject}} avatar",
        "variables" => %{"subject" => ["founder"]},
        "collectionTiers" => [
          %{
            "tier" => 1,
            "styleEdits" => [%{"id" => "neon", "prompt" => "Neon finish"}]
          },
          %{
            "tier" => 2,
            "parentTier" => 1,
            "styleEdits" => [%{"id" => "light", "prompt" => "Shift lighting mood"}]
          }
        ]
      })

    tier2 = batch.id |> Batches.list_jobs() |> Enum.find(&(&1.style_id == "t2_light__t1_neon"))
    assert String.contains?(tier2.prompt, "Preserve identity")
  end

  test "preview and create agree on total job count for tiered recipes" do
    u = uid()

    recipe = %{
      "promptTemplate" => "{{subject}} avatar",
      "variables" => %{"subject" => ["founder", "designer"]},
      "collectionTiers" => [
        %{
          "tier" => 1,
          "styleEdits" => [
            %{"id" => "a", "prompt" => "Edit A"},
            %{"id" => "b", "prompt" => "Edit B"}
          ]
        },
        %{
          "tier" => 2,
          "parentTier" => 1,
          "styleEdits" => [%{"id" => "child", "prompt" => "Child edit"}]
        }
      ]
    }

    assert {:ok, preview} = Batches.preview_programmatic_batch(recipe, %{}, 5)
    assert {:ok, batch} = Batches.create_programmatic_batch(u, recipe)
    assert preview.total_jobs == batch.total_jobs
    assert preview.collection_summary.jobs_per_avatar == 5
    assert preview.collection_summary.budget.total_jobs == preview.total_jobs
  end

  test "batch_collection_metrics summarizes tiered edit progress" do
    u = uid()

    {:ok, batch} =
      Batches.create_programmatic_batch(u, %{
        "promptTemplate" => "{{subject}} avatar",
        "variables" => %{"subject" => ["founder"]},
        "collectionTiers" => [
          %{"tier" => 1, "styleEdits" => [%{"id" => "neon", "prompt" => "Neon finish"}]},
          %{
            "tier" => 2,
            "parentTier" => 1,
            "styleEdits" => [%{"id" => "light", "prompt" => "Lighting shift"}]
          }
        ]
      })

    metrics = Batches.batch_collection_metrics(batch.id)

    assert metrics.total_edits == 2
    assert metrics.max_tier == 2
    assert metrics.waiting_edits == 2
    assert metrics.tiers[1] == 1
    assert metrics.tiers[2] == 1
    assert metrics.tier_progress[1].total == 1
    assert metrics.tier_progress[2].waiting == 1
  end

  test "batch_progress_payload includes live collection metrics" do
    u = uid()

    {:ok, batch} =
      Batches.create_programmatic_batch(u, %{
        "promptTemplate" => "{{subject}} avatar",
        "variables" => %{"subject" => ["founder"]},
        "collectionTiers" => [
          %{"tier" => 1, "styleEdits" => [%{"id" => "neon", "prompt" => "Neon finish"}]}
        ]
      })

    payload = Batches.batch_progress_payload(batch)
    assert payload["collectionMetrics"]["totalEdits"] == 1
    assert payload["collectionMetrics"]["tierProgress"]["1"]["waiting"] == 1
  end

  test "batch_limits exposes configured orchestration caps" do
    limits = Batches.batch_limits()

    assert limits.max_jobs_per_batch == Batches.max_jobs_per_batch()
    assert limits.max_collection_tiers == Batches.max_collection_tiers()
    assert limits.max_edits_per_tier == Batches.max_edits_per_tier()
    assert is_integer(limits.max_prompt_chars)
  end

  test "preview collection summary includes near-cap tier edit warnings" do
    edits = for index <- 1..45, do: %{"id" => "edit_#{index}", "prompt" => "Edit #{index}"}

    recipe = %{
      "promptTemplate" => "{{subject}} avatar",
      "variables" => %{"subject" => ["founder"]},
      "collectionTiers" => [%{"tier" => 1, "styleEdits" => edits}]
    }

    assert {:ok, preview} = Batches.preview_programmatic_batch(recipe, %{}, 1)

    assert Enum.any?(preview.collection_summary.warnings, fn warning ->
      warning.code == :tier_edits_near_cap and warning.severity == "warning"
    end)

    assert preview.collection_summary.budget.jobs_remaining ==
             Batches.max_jobs_per_batch() - preview.total_jobs
  end

  test "collection tier limits honor runtime configuration" do
    u = uid()
    original_config = Application.get_env(:avatar_backend, AvatarBackend.Batches)

    on_exit(fn ->
      Application.put_env(:avatar_backend, AvatarBackend.Batches, original_config)
    end)

    Application.put_env(:avatar_backend, AvatarBackend.Batches,
      Keyword.merge(original_config || [], max_collection_tiers: 2, max_edits_per_tier: 3)
    )

    assert {:error, :invalid_collection_tiers} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "{{subject}} avatar",
               "variables" => %{"subject" => ["founder"]},
               "collectionTiers" => [
                 %{"tier" => 1, "styleEdits" => [%{"id" => "a", "prompt" => "A"}]},
                 %{"tier" => 2, "parentTier" => 1, "styleEdits" => [%{"id" => "b", "prompt" => "B"}]},
                 %{"tier" => 3, "parentTier" => 2, "styleEdits" => [%{"id" => "c", "prompt" => "C"}]}
               ]
             })

    too_many = for index <- 1..4, do: %{"id" => "edit_#{index}", "prompt" => "Edit #{index}"}

    assert {:error, :invalid_collection_tiers} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "{{subject}} avatar",
               "variables" => %{"subject" => ["founder"]},
               "collectionTiers" => [%{"tier" => 1, "styleEdits" => too_many}]
             })
  end

  test "failed base avatars fail waiting style edits" do
    u = uid()

    {:ok, batch} =
      Batches.create_batch(u, [
        %{
          "prompt" => "base avatar",
          "styleEdits" => [%{"id" => "neon_hair", "prompt" => "Change hair to bright neon green"}]
        }
      ])

    [base] = receive_enqueued(u, 1)
    assert {:ok, _} = Batches.report(base.id, :failed, %{"error" => "base failed"})

    assert_batch(batch.id, fn stored ->
      stored.status == :failed and stored.failed_jobs == 2
    end)

    jobs = Batches.list_jobs(batch.id)
    assert Enum.all?(jobs, &(&1.status == :failed))
  end

  test "procedural preview resolves generated prompts without dispatching jobs" do
    use_prompt_planner(AvatarBackend.Test.ProceduralPromptPlanner)

    recipe = %{
      "generatePrompts" => true,
      "count" => 2,
      "brief" => "operator avatar"
    }

    assert {:ok, preview} = Batches.preview_programmatic_batch(recipe, %{}, 10)
    assert preview.total_jobs == 2

    assert Enum.map(preview.sample_jobs, & &1.prompt) == [
             "operator avatar procedural prompt 1, unique composition 1, distinct lighting 1",
             "operator avatar procedural prompt 2, unique composition 2, distinct lighting 2"
           ]

    refute_receive {:cloud_task_enqueued, _job}, 200
  end

  test "procedural recipes reject duplicate planner prompts" do
    use_prompt_planner(AvatarBackend.Test.DuplicatePromptPlanner)

    assert {:error, :duplicate_procedural_prompts} =
             Batches.create_programmatic_batch(uid(), %{
               "procedural" => %{"count" => 2, "brief" => "avatar"}
             })
  end

  test "previews a programmatic batch without dispatching jobs" do
    recipe = %{
      "promptTemplate" => "{{style}} avatar {{variant}}",
      "variables" => %{"style" => ["cinematic", "editorial"]},
      "variants" => 2
    }

    assert {:ok, preview} = Batches.preview_programmatic_batch(recipe, %{}, 3)
    assert preview.total_jobs == 4
    assert length(preview.sample_jobs) == 3

    assert Enum.map(preview.sample_jobs, & &1.prompt) == [
             "cinematic avatar 1",
             "cinematic avatar 2",
             "editorial avatar 1"
           ]

    refute_receive {:cloud_task_enqueued, _job}, 200
  end

  test "programmatic generation rejects invalid recipes" do
    u = uid()

    assert {:error, :missing_prompt_template} =
             Batches.create_programmatic_batch(u, %{"variables" => %{"style" => ["a"]}})

    assert {:error, :invalid_variables} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "A {{style}} avatar",
               "variables" => %{"style" => []}
             })

    assert {:error, :invalid_variant_count} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "A portrait",
               "variants" => 0
             })

    assert {:error, :unresolved_template_variables} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "A {{missing}} avatar",
               "variables" => %{"style" => ["cinematic"]}
             })

    assert {:error, :invalid_variables} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "A {{style}} avatar",
               "variables" => [
                 %{"name" => "style", "values" => ["cinematic"]},
                 %{"name" => "style", "values" => ["editorial"]}
               ]
             })

    assert {:error, :payload_too_large} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "#{String.duplicate("a", 4_000)} {{style}}",
               "variables" => %{"style" => ["cinematic"]}
             })

    assert {:error, :invalid_prompt_parts} =
             Batches.create_programmatic_batch(u, %{
               "promptParts" => [%{"bad" => "missing text"}]
             })

    assert {:error, :invalid_matrix_strategy} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "A {{style}} avatar",
               "strategy" => "random",
               "variables" => %{"style" => ["cinematic"]}
             })

    assert {:error, :invalid_zip_variables} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "{{subject}} {{style}}",
               "matrixStrategy" => "zip",
               "variables" => %{
                 "subject" => ["founder", "designer"],
                 "style" => ["cinematic"]
               }
             })

    assert {:error, :invalid_matrix_rows} =
             Batches.create_programmatic_batch(u, %{
               "promptTemplate" => "{{subject}} avatar",
               "variables" => %{"subject" => ["founder"]},
               "include" => [%{"subject" => ["not", "scalar"]}]
             })
  end

  test "keeps shared batch reference server-side only" do
    u = uid()

    assert {:ok, %Batch{} = batch} =
             Batches.create_batch(u, [%{"prompt" => "avatar"}],
               reference_image: "https://cdn.example.test/source.png"
             )

    assert batch.reference_image == "https://cdn.example.test/source.png"
    assert Batch.to_map(batch)["referenceImage"] == nil
    [job] = receive_enqueued(u, 1)
    assert job.reference_image == nil
  end

  test "report on an unknown job returns an error" do
    assert {:error, :unknown_job} = Batches.report("job_missing", :completed, %{})
  end

  test "duplicate terminal callbacks are ignored (idempotent)" do
    u = uid()
    {:ok, _batch} = Batches.create_batch(u, specs(1))
    [job] = receive_enqueued(u, 1)

    assert {:ok, _} = Batches.report(job.id, :completed, %{"imageUrl" => "https://img/x.png"})
    # Orchestrator has stopped after finishing; duplicate degrades gracefully.
    assert {:ok, _} = Batches.report(job.id, :completed, %{"imageUrl" => "https://img/x.png"})
  end

  test "degraded worker callbacks update batch counters after orchestrator exits" do
    u = uid()
    Events.subscribe(Events.user_topic(u))

    {:ok, batch} = Batches.create_batch(u, specs(2))
    [first, second] = receive_enqueued(u, 2)
    stop_orchestrator(batch.id)

    assert {:ok, :degraded} =
             Batches.report(first.id, :completed, %{"imageUrl" => "https://img/1.png"})

    assert_receive %Phoenix.Socket.Broadcast{event: "batch_progress", payload: payload}, 1_000
    assert payload["completedJobs"] == 1

    assert {:ok, :degraded} =
             Batches.report(second.id, :completed, %{"imageUrl" => "https://img/2.png"})

    assert_receive %Phoenix.Socket.Broadcast{event: "batch_completed", payload: completed}, 1_000
    assert completed["status"] == "completed"
    assert completed["completedJobs"] == 2

    assert {:ok, stored} = Batches.get_batch(batch.id)
    assert stored.status == :completed
    assert stored.completed_jobs == 2

    assert {:ok, :ignored} =
             Batches.report(second.id, :completed, %{"imageUrl" => "https://img/2.png"})

    assert {:ok, still_stored} = Batches.get_batch(batch.id)
    assert still_stored.completed_jobs == 2
  end

  test "degraded cancellation updates queued jobs after orchestrator exits" do
    u = uid()
    {:ok, batch} = Batches.create_batch(u, specs(3))
    receive_enqueued(u, 3)
    stop_orchestrator(batch.id)

    assert {:ok, cancelled} = Batches.cancel_batch(u, batch.id)
    assert cancelled.status == :cancelled
    assert cancelled.cancelled_jobs == 3

    jobs = Batches.list_jobs(batch.id)
    assert Enum.all?(jobs, &(&1.status == :cancelled))
  end

  test "recovers orphaned running batches by restarting orchestration" do
    u = uid()
    {:ok, batch} = Batches.create_batch(u, specs(2))
    receive_enqueued(u, 2)
    stop_orchestrator(batch.id)

    Batches.recover_active_batches()
    assert is_pid(wait_for_orchestrator(batch.id))
  end

  test "recovery restores in-flight slots before dispatching pending jobs" do
    original_config = Application.get_env(:avatar_backend, AvatarBackend.Batches)

    Application.put_env(
      :avatar_backend,
      AvatarBackend.Batches,
      Keyword.put(original_config, :max_per_user_concurrency, 1)
    )

    on_exit(fn ->
      Application.put_env(:avatar_backend, AvatarBackend.Batches, original_config)
    end)

    AvatarBackend.Batches.Scheduler.reset()

    u = uid()
    {:ok, batch} = Batches.create_batch(u, specs(2))
    [first] = receive_enqueued(u, 1)
    refute_receive {:cloud_task_enqueued, %{user_id: ^u}}, 200

    stop_orchestrator(batch.id)
    AvatarBackend.Batches.Scheduler.reset()
    assert AvatarBackend.Batches.Scheduler.stats().global == 0

    Batches.recover_active_batches()
    assert is_pid(wait_for_orchestrator(batch.id))
    assert AvatarBackend.Batches.Scheduler.stats().global == 1
    refute_receive {:cloud_task_enqueued, %{user_id: ^u}}, 200

    assert {:ok, _} = Batches.report(first.id, :completed, %{"imageUrl" => "https://img/1.png"})
    [second] = receive_enqueued(u, 1)
    assert {:ok, _} = Batches.report(second.id, :completed, %{"imageUrl" => "https://img/2.png"})
  end

  test "recovery seeds all in-flight slots before dispatching other recovered batches" do
    original_config = Application.get_env(:avatar_backend, AvatarBackend.Batches)

    Application.put_env(
      :avatar_backend,
      AvatarBackend.Batches,
      original_config
      |> Keyword.put(:max_global_concurrency, 1)
      |> Keyword.put(:max_per_user_concurrency, 1)
    )

    on_exit(fn ->
      Application.put_env(:avatar_backend, AvatarBackend.Batches, original_config)
    end)

    AvatarBackend.Batches.Scheduler.reset()

    first_user = uid()
    second_user = uid()

    {:ok, first_batch} = Batches.create_batch(first_user, specs(1))
    [first_job] = receive_enqueued(first_user, 1)

    {:ok, second_batch} = Batches.create_batch(second_user, specs(1))
    refute_receive {:cloud_task_enqueued, %{user_id: ^second_user}}, 200

    stop_orchestrator(first_batch.id)
    stop_orchestrator(second_batch.id)
    AvatarBackend.Batches.Scheduler.reset()

    Batches.recover_active_batches()
    assert is_pid(wait_for_orchestrator(first_batch.id))
    assert is_pid(wait_for_orchestrator(second_batch.id))
    assert AvatarBackend.Batches.Scheduler.stats().global == 1
    refute_receive {:cloud_task_enqueued, %{user_id: ^second_user}}, 200

    assert {:ok, _} =
             Batches.report(first_job.id, :completed, %{"imageUrl" => "https://img/1.png"})

    [second_job] = receive_enqueued(second_user, 1)

    assert {:ok, _} =
             Batches.report(second_job.id, :completed, %{"imageUrl" => "https://img/2.png"})

    assert {:ok, completed} = Batches.store_impl().get_job(second_job.id)
    assert completed.status == :completed
  end

  test "recovery reconciles stale batch counters from terminal jobs" do
    u = uid()
    {:ok, batch} = Batches.create_batch(u, specs(3))
    [first, second, third] = receive_enqueued(u, 3)
    stop_orchestrator(batch.id)

    {:ok, _} =
      AvatarBackend.Batches.store_impl().update_job(first.id, %{
        status: :completed,
        image_url: "https://img/1.png"
      })

    Batches.recover_active_batches()
    assert is_pid(wait_for_orchestrator(batch.id))

    assert {:ok, _} = Batches.report(second.id, :completed, %{"imageUrl" => "https://img/2.png"})

    assert {:ok, _} = Batches.report(third.id, :completed, %{"imageUrl" => "https://img/3.png"})

    assert {:ok, completed} = Batches.store_impl().get_job(third.id)
    assert completed.status == :completed

    assert {:ok, stored} = Batches.get_batch(batch.id)
    assert stored.status == :completed
    assert stored.completed_jobs == 3
  end

  test "recovery finalizes stale batches whose jobs are already terminal" do
    u = uid()
    {:ok, batch} = Batches.create_batch(u, specs(2))
    [first, second] = receive_enqueued(u, 2)
    stop_orchestrator(batch.id)

    {:ok, _} =
      AvatarBackend.Batches.store_impl().update_job(first.id, %{
        status: :completed,
        image_url: "https://img/1.png"
      })

    {:ok, _} =
      AvatarBackend.Batches.store_impl().update_job(second.id, %{
        status: :completed,
        image_url: "https://img/2.png"
      })

    stats = Batches.recover_active_batches()
    assert stats.finalized >= 1

    assert {:ok, stored} = Batches.get_batch(batch.id)
    assert stored.status == :completed
    assert stored.completed_jobs == 2
  end
end
