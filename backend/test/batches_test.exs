defmodule AvatarBackend.BatchesTest do
  # async: false — exercises the global Scheduler/Store singletons and app env.
  use ExUnit.Case, async: false

  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.Batch
  alias AvatarBackend.Events

  setup do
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

  test "creates a batch, persists it, and starts running" do
    u = uid()
    Events.subscribe(Events.user_topic(u))

    assert {:ok, %Batch{} = batch} = Batches.create_batch(u, specs(3))
    assert batch.total_jobs == 3
    assert {:ok, stored} = Batches.get_batch(batch.id)
    assert stored.user_id == u

    assert_receive %Phoenix.Socket.Broadcast{event: "batch_started"}, 1_000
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

  test "rejects empty and oversized batches" do
    u = uid()
    assert {:error, :empty_batch} = Batches.create_batch(u, [])
    too_many = Batches.max_jobs_per_batch() + 1
    assert {:error, :too_many_jobs} = Batches.create_batch(u, specs(too_many))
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
end
