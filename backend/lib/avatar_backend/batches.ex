defmodule AvatarBackend.Batches do
  @moduledoc """
  Batch orchestration context — the public API for creating, tracking, reporting
  on, and cancelling avatar batches. Controllers and channels call into here;
  business logic lives here and in the orchestration processes.
  """
  require Logger

  alias AvatarBackend.Batches.{
    AvatarJob,
    Batch,
    GachaRarity,
    Limits,
    Orchestrator,
    ProgrammaticGeneration,
    Webhook
  }
  alias AvatarBackend.{CloudTasks, Events, ImageStorage, RequestLimits}

  @registry AvatarBackend.Batches.Registry
  @supervisor AvatarBackend.Batches.OrchestratorSupervisor
  @max_prompt_chars 4_000
  @max_reference_image_chars 12_000_000
  @max_durable_reference_image_chars 900_000

  # --- configuration accessors -------------------------------------------------

  def config, do: Application.get_env(:avatar_backend, __MODULE__, [])
  def store_impl, do: config()[:store]
  def cloud_tasks_impl, do: config()[:cloud_tasks]
  def max_jobs_per_batch, do: batch_limits().max_jobs_per_batch
  def max_collection_tiers, do: batch_limits().max_collection_tiers
  def max_edits_per_tier, do: batch_limits().max_edits_per_tier

  @doc """
  Returns configured batch orchestration limits for clients and automation scripts.

  Mirrors env-driven caps so UIs can validate recipes against the same bounds as
  the backend before calling preview or create.
  """
  def batch_limits, do: Limits.base_limits()

  @doc "Returns effective limits for a user, including subscription tier overrides."
  def batch_limits_for_user(uid, token \\ nil) when is_binary(uid), do: Limits.for_user(uid, token)

  defp programmatic_expand_opts(limits) do
    Limits.expand_opts(limits || batch_limits())
  end

  # --- batch lifecycle ---------------------------------------------------------

  @doc """
  Creates a batch and its jobs from a list of specs (`%{"prompt" => ..., "model" => ...}`),
  persists them, and starts the orchestrator. Returns `{:ok, batch}`.
  """
  def create_batch(uid, job_specs, attrs \\ %{}) when is_binary(uid) and is_list(job_specs) do
    attrs = attrs_map(attrs)
    limits = Map.get(attrs, :limits)

    with {:ok, job_specs} <- normalize_job_specs(job_specs, limits) do
      now = DateTime.utc_now()
      batch_id = generate_id("batch")

      with {:ok, reference_image} <- normalize_batch_reference(uid, batch_id, attrs),
           {:ok, webhook_url} <- normalize_webhook_url(attrs) do
        batch = %Batch{
          id: batch_id,
          user_id: uid,
          status: :pending,
          total_jobs: expanded_count(job_specs),
          reference_image: reference_image,
          webhook_url: webhook_url,
          created_at: now,
          updated_at: now
        }

        case build_jobs(job_specs, batch_id, uid, now) do
          {:error, reason} ->
            {:error, reason}

          jobs when is_list(jobs) ->
            with :ok <- store_impl().create_batch(batch, jobs) do
              case DynamicSupervisor.start_child(@supervisor, {Orchestrator, {batch, jobs}}) do
                {:ok, _pid} -> {:ok, batch}
                {:error, {:already_started, _pid}} -> {:ok, batch}
                {:error, reason} -> {:error, reason}
              end
            end
        end
      end
    end
  end

  @doc """
  Creates a batch from one or more programmatic generation recipes.

  Recipes expand to the same job specs accepted by `create_batch/3`, so all
  validation, storage, scheduling, realtime progress, and cancellation behavior
  remains identical after expansion.
  """
  def create_programmatic_batch(uid, recipe_or_recipes, attrs \\ %{}) when is_binary(uid) do
    attrs = attrs_map(attrs)
    limits = Map.get(attrs, :limits) || batch_limits_for_user(uid, Map.get(attrs, :id_token))
    attrs = Map.drop(attrs, [:id_token, :limits])

    with {:ok, job_specs} <-
           ProgrammaticGeneration.expand(recipe_or_recipes, programmatic_expand_opts(limits)) do
      create_batch(uid, job_specs, Map.put(attrs, :limits, limits))
    end
  end

  @doc """
  Expands and validates a programmatic generation request without creating a
  persisted batch or dispatching work. Intended for automation dry-runs.

  Options (via `opts` keyword list):
    * `:limits` — effective quota map from `batch_limits_for_user/2`
    * `:warning_severity` — `:all`, `:critical`, or `:none` to filter preview warnings
  """
  def preview_programmatic_batch(recipe_or_recipes, attrs \\ %{}, sample_limit \\ 10, opts \\ []) do
    limits = Keyword.get(opts, :limits) || Map.get(attrs, :limits) || batch_limits()
    warning_severity = Keyword.get(opts, :warning_severity, :all)
    expand_opts = programmatic_expand_opts(limits)

    with {:ok, job_specs} <- ProgrammaticGeneration.expand(recipe_or_recipes, expand_opts),
         {:ok, normalized_specs} <- normalize_job_specs(job_specs, limits),
         :ok <- validate_batch_reference(attrs) do
      total_jobs = expanded_count(normalized_specs)

      summary =
        normalized_specs
        |> ProgrammaticGeneration.collection_summary()
        |> ProgrammaticGeneration.enrich_collection_summary(total_jobs, expand_opts)
        |> ProgrammaticGeneration.filter_collection_warnings(warning_severity)

      {:ok,
       %{
         total_jobs: total_jobs,
         collection_summary: summary,
         sample_jobs: Enum.take(normalized_specs, max(sample_limit, 0))
       }}
    end
  end

  @doc "Fetches a batch by id."
  def get_batch(batch_id), do: store_impl().get_batch(batch_id)

  @doc "Lists the jobs of a batch."
  def list_jobs(batch_id), do: store_impl().list_jobs(batch_id)

  @doc """
  Summarizes live collection depth/progress from persisted batch jobs.

  Used by batch detail responses and dashboards tracking tiered style-edit trees.
  """
  def batch_collection_metrics(batch_id) do
    edits =
      batch_id
      |> list_jobs()
      |> Enum.filter(&(&1.kind == :edit))

    if edits == [] do
      nil
    else
      tier_groups = Enum.group_by(edits, fn job -> job.style_tier || 1 end)

      tier_counts =
        tier_groups
        |> Enum.map(fn {tier, tier_jobs} -> {tier, length(tier_jobs)} end)
        |> Enum.sort_by(fn {tier, _count} -> tier end)
        |> Map.new()

      tier_progress =
        tier_groups
        |> Enum.map(fn {tier, tier_jobs} ->
          {tier, tier_job_progress(tier_jobs)}
        end)
        |> Enum.sort_by(fn {tier, _progress} -> tier end)
        |> Map.new()

      %{
        total_edits: length(edits),
        max_tier: tier_counts |> Map.keys() |> Enum.max(fn -> 0 end),
        tiers: tier_counts,
        tier_progress: tier_progress,
        completed_edits: Enum.count(edits, &(&1.status == :completed)),
        failed_edits: Enum.count(edits, &(&1.status == :failed)),
        waiting_edits: Enum.count(edits, &(&1.status == :waiting)),
        running_edits: Enum.count(edits, &(&1.status in [:pending, :dispatched, :running]))
      }
    end
  end

  @doc "Batch map for REST and realtime progress, including live collection metrics when present."
  def batch_progress_payload(%Batch{} = batch) do
    batch
    |> Batch.to_map()
    |> enrich_batch_map(batch.id)
  end

  @doc "Adds collectionMetrics to a batch JSON map when the batch has style-edit jobs."
  def enrich_batch_map(batch_map, batch_id) when is_map(batch_map) do
    case batch_collection_metrics(batch_id) do
      nil -> batch_map
      metrics -> Map.put(batch_map, "collectionMetrics", collection_metrics_json(metrics))
    end
  end

  @doc "Encodes collection metrics for JSON responses and PubSub payloads."
  def collection_metrics_json(metrics) when is_map(metrics) do
    %{
      "totalEdits" => metrics.total_edits,
      "maxTier" => metrics.max_tier,
      "completedEdits" => metrics.completed_edits,
      "failedEdits" => metrics.failed_edits,
      "waitingEdits" => metrics.waiting_edits,
      "runningEdits" => metrics.running_edits,
      "tiers" =>
        metrics.tiers
        |> Enum.map(fn {tier, count} -> {Integer.to_string(tier), count} end)
        |> Map.new(),
      "tierProgress" =>
        metrics.tier_progress
        |> Enum.map(fn {tier, progress} ->
          {Integer.to_string(tier), tier_progress_json(progress)}
        end)
        |> Map.new()
    }
  end

  @doc """
  Builds a PubSub/webhook payload when every edit job in a collection tier reaches
  a terminal state.
  """
  def collection_tier_completed_payload(%Batch{} = batch, tier) when is_integer(tier) do
    tier_jobs =
      batch.id
      |> list_jobs()
      |> Enum.filter(fn job -> job.kind == :edit and (job.style_tier || 1) == tier end)

    payload = %{
      "batchId" => batch.id,
      "tier" => tier,
      "total" => length(tier_jobs),
      "completed" => Enum.count(tier_jobs, &(&1.status == :completed)),
      "failed" => Enum.count(tier_jobs, &(&1.status == :failed)),
      "cancelled" => Enum.count(tier_jobs, &(&1.status == :cancelled))
    }

    case batch_collection_metrics(batch.id) do
      nil -> payload
      metrics -> Map.put(payload, "collectionMetrics", collection_metrics_json(metrics))
    end
  end

  @doc "Delivers a signed webhook when the batch has a configured callback URL."
  def deliver_batch_webhook(%Batch{} = batch, event, payload)
      when is_binary(event) and is_map(payload) do
    Webhook.deliver(batch, event, payload)
  end

  defp tier_job_progress(jobs) do
    %{
      total: length(jobs),
      completed: Enum.count(jobs, &(&1.status == :completed)),
      failed: Enum.count(jobs, &(&1.status == :failed)),
      waiting: Enum.count(jobs, &(&1.status == :waiting)),
      running: Enum.count(jobs, &(&1.status in [:pending, :dispatched, :running]))
    }
  end

  defp tier_progress_json(progress) do
    %{
      "total" => progress.total,
      "completed" => progress.completed,
      "failed" => progress.failed,
      "waiting" => progress.waiting,
      "running" => progress.running
    }
  end

  @doc "True when the batch exists and belongs to the given user."
  def owner?(batch_id, uid) do
    case get_batch(batch_id) do
      {:ok, %Batch{user_id: ^uid}} -> true
      _ -> false
    end
  end

  @doc "Cancels a batch the user owns."
  def cancel_batch(uid, batch_id) do
    case get_batch(batch_id) do
      {:ok, %Batch{user_id: ^uid, status: status} = batch}
      when status in [:completed, :failed, :cancelled] ->
        {:ok, batch}

      {:ok, %Batch{user_id: ^uid}} ->
        case whereis(batch_id) do
          {:ok, pid} ->
            try do
              Orchestrator.cancel(pid)
            catch
              :exit, _ -> cancel_without_orchestrator(batch_id)
            end

          :error ->
            cancel_without_orchestrator(batch_id)
        end

      {:ok, _other} ->
        {:error, :forbidden}

      :error ->
        {:error, :not_found}
    end
  end

  @doc """
  Restarts orchestration for persisted pending/running batches.

  Used on application startup after the durable store, scheduler, registry and
  orchestrator supervisor are running. Terminal-but-not-finalized batches are
  finalized from their job projection; batches with pending/running work get a
  fresh orchestrator.
  """
  def recover_active_batches do
    recoverable =
      store_impl().list_recoverable_batches()
      |> Enum.map(fn %Batch{} = batch -> {batch, list_jobs(batch.id)} end)

    recoverable
    |> Enum.flat_map(fn {_batch, jobs} -> Enum.filter(jobs, &AvatarJob.in_flight?/1) end)
    |> AvatarBackend.Batches.Scheduler.restore_in_flight()

    recoverable
    |> Enum.reduce(%{recovered: 0, finalized: 0, skipped: 0}, fn batch, acc ->
      case recover_batch(batch) do
        :recovered -> Map.update!(acc, :recovered, &(&1 + 1))
        :finalized -> Map.update!(acc, :finalized, &(&1 + 1))
        :skipped -> Map.update!(acc, :skipped, &(&1 + 1))
      end
    end)
  end

  @doc """
  Reports a worker event for a job (`:started | :completed | :failed`). Routes to
  the batch's orchestrator; degrades to a direct store update + broadcast if the
  orchestrator is no longer running.
  """
  def report(job_id, event, attrs \\ %{}) when event in [:started, :completed, :failed] do
    case store_impl().get_job(job_id) do
      {:ok, %AvatarJob{} = job} ->
        if AvatarJob.terminal?(job) do
          {:ok, :ignored}
        else
          case report_gate(job, event, attrs) do
            :continue ->
              case whereis(job.batch_id) do
                {:ok, pid} ->
                  try do
                    Orchestrator.report(pid, job_id, event, attrs)
                  catch
                    :exit, _ -> degraded_report(job, event, attrs)
                  end

                :error ->
                  degraded_report(job, event, attrs)
              end

            {:halt, result} ->
              result
          end
        end

      :error ->
        {:error, :unknown_job}
    end
  end

  # --- helpers -----------------------------------------------------------------

  defp recover_batch({%Batch{} = batch, jobs}) do
    case whereis(batch.id) do
      {:ok, _pid} ->
        :skipped

      :error ->
        cond do
          jobs == [] ->
            :skipped

          Enum.all?(jobs, &AvatarJob.terminal?/1) ->
            finalize_recovered_batch(batch, jobs)
            :finalized

          true ->
            start_recovered_orchestrator(batch, jobs)
        end
    end
  end

  defp start_recovered_orchestrator(batch, jobs) do
    case DynamicSupervisor.start_child(@supervisor, {Orchestrator, {batch, jobs}}) do
      {:ok, _pid} ->
        :recovered

      {:error, {:already_started, _pid}} ->
        :skipped

      {:error, reason} ->
        Logger.error("Failed to recover batch #{batch.id}: #{inspect(reason)}")
        :skipped
    end
  end

  defp finalize_recovered_batch(batch, jobs) do
    counts = job_counts(jobs)

    status =
      if counts.failed_jobs >= batch.total_jobs and batch.total_jobs > 0,
        do: :failed,
        else: :completed

    store_impl().update_batch(batch.id, Map.put(counts, :status, status))
  end

  defp job_counts(jobs) do
    %{
      completed_jobs: count_existing(jobs, :completed),
      failed_jobs: count_existing(jobs, :failed),
      cancelled_jobs: count_existing(jobs, :cancelled)
    }
  end

  defp normalize_job_specs(job_specs, limits) do
    normalized =
      Enum.reduce_while(job_specs, {:ok, []}, fn spec, {:ok, acc} ->
        case normalize_job_spec(spec) do
          {:ok, normalized} -> {:cont, {:ok, [normalized | acc]}}
          {:error, reason} -> {:halt, {:error, reason}}
        end
      end)

    with {:ok, specs} <- normalized,
         specs <- Enum.reverse(specs),
         :ok <- validate_count(specs, limits) do
      {:ok, specs}
    end
  end

  defp normalize_job_spec(spec) when is_map(spec) do
    prompt = Map.get(spec, "prompt") || Map.get(spec, :prompt)
    model = Map.get(spec, "model") || Map.get(spec, :model)
    reference_image = Map.get(spec, "referenceImage") || Map.get(spec, :reference_image)

    style_edits =
      Map.get(spec, "styleEdits") || Map.get(spec, :style_edits) || Map.get(spec, "edits") ||
        Map.get(spec, :edits)

    rarity_features = GachaRarity.rarity_features_from(spec)
    gacha_tier = Map.get(spec, "gachaTier") || Map.get(spec, :gacha_tier)

    with {:ok, prompt} <- normalize_prompt(prompt),
         :ok <- validate_model(model),
         {:ok, reference_image} <- normalize_job_reference(reference_image),
         {:ok, gacha_tier} <- GachaRarity.normalize_tier(gacha_tier),
         {:ok, rarity_features} <- GachaRarity.normalize_features(rarity_features),
         {:ok, style_edits} <- normalize_style_edits(style_edits) do
      {:ok,
       %{
         prompt: prompt,
         model: model,
         reference_image: reference_image,
         style_edits: style_edits,
         gacha_tier: gacha_tier,
         rarity_features: rarity_features
       }}
    end
  end

  defp normalize_job_spec(_spec), do: {:error, :invalid_job}

  defp normalize_prompt(prompt) when is_binary(prompt) do
    trimmed = String.trim(prompt)

    cond do
      trimmed == "" -> {:error, :missing_prompt}
      byte_size(trimmed) > @max_prompt_chars -> {:error, :payload_too_large}
      true -> {:ok, trimmed}
    end
  end

  defp normalize_prompt(_prompt), do: {:error, :missing_prompt}

  defp normalize_style_edits(nil), do: {:ok, []}

  defp normalize_style_edits(edits) when is_list(edits) do
    edits
    |> Enum.reduce_while({:ok, []}, fn edit, {:ok, acc} ->
      case normalize_style_edit(edit) do
        {:ok, normalized} -> {:cont, {:ok, [normalized | acc]}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, edits} -> validate_unique_style_edit_ids(Enum.reverse(edits))
      error -> error
    end
  end

  defp normalize_style_edits(_edits), do: {:error, :invalid_style_edits}

  defp validate_unique_style_edit_ids(edits) do
    ids = Enum.map(edits, & &1.id)

    cond do
      length(ids) != length(Enum.uniq(ids)) ->
        {:error, :invalid_style_edits}

      true ->
        with :ok <- validate_style_edit_acyclic(edits) do
          validate_style_edit_parent_refs(edits)
        end
    end
  end

  defp validate_style_edit_acyclic(edits) do
    id_to_parent = Map.new(edits, fn edit -> {edit.id, edit.parent_style_id} end)

    cyclic? =
      Enum.any?(edits, fn edit ->
        style_edit_cycle?(edit.id, id_to_parent, MapSet.new([edit.id]))
      end)

    if cyclic? do
      {:error, :invalid_style_edits}
    else
      :ok
    end
  end

  defp style_edit_cycle?(current, id_to_parent, visited) do
    case Map.get(id_to_parent, current) do
      nil ->
        false

      parent ->
        if MapSet.member?(visited, parent) do
          true
        else
          style_edit_cycle?(parent, id_to_parent, MapSet.put(visited, parent))
        end
    end
  end

  defp validate_style_edit_parent_refs(edits) do
    id_set = MapSet.new(Enum.map(edits, & &1.id))

    invalid? =
      Enum.any?(edits, fn edit ->
        case edit.parent_style_id do
          nil ->
            false

          parent_id ->
            parent_id == edit.id or not MapSet.member?(id_set, parent_id)
        end
      end)

    if invalid? do
      {:error, :invalid_style_edits}
    else
      {:ok, edits}
    end
  end

  defp normalize_style_edit(edit) when is_map(edit) do
    id = Map.get(edit, "id") || Map.get(edit, :id)
    prompt = Map.get(edit, "prompt") || Map.get(edit, :prompt)
    model = Map.get(edit, "model") || Map.get(edit, :model)

    parent_style_id =
      Map.get(edit, "parentStyleId") || Map.get(edit, :parent_style_id)

    tier = Map.get(edit, "tier") || Map.get(edit, :tier)

    with {:ok, id} <- normalize_style_id(id),
         {:ok, prompt} <- normalize_prompt(prompt),
         :ok <- validate_model(model),
         {:ok, parent_style_id} <- normalize_optional_style_id(parent_style_id),
         {:ok, gacha_tier} <- GachaRarity.tier_from_map(edit) do
      {:ok,
       %{
         id: id,
         prompt: prompt,
         model: model,
         parent_style_id: parent_style_id,
         tier: tier,
         gacha_tier: gacha_tier
       }}
    end
  end

  defp normalize_style_edit(_edit), do: {:error, :invalid_style_edits}

  defp normalize_style_id(id) when is_binary(id) do
    trimmed = String.trim(id)

    cond do
      trimmed == "" -> {:error, :invalid_style_edits}
      byte_size(trimmed) > 80 -> {:error, :invalid_style_edits}
      Regex.match?(~r/^[a-zA-Z0-9_.-]+$/, trimmed) -> {:ok, trimmed}
      true -> {:error, :invalid_style_edits}
    end
  end

  defp normalize_style_id(_id), do: {:error, :invalid_style_edits}

  defp normalize_optional_style_id(nil), do: {:ok, nil}

  defp normalize_optional_style_id(id) when is_binary(id) do
    trimmed = String.trim(id)

    cond do
      trimmed == "" -> {:ok, nil}
      byte_size(trimmed) > 80 -> {:error, :invalid_style_edits}
      Regex.match?(~r/^[a-zA-Z0-9_.-]+$/, trimmed) -> {:ok, trimmed}
      true -> {:error, :invalid_style_edits}
    end
  end

  defp normalize_optional_style_id(_id), do: {:error, :invalid_style_edits}

  defp build_jobs(job_specs, batch_id, uid, now) do
    job_specs
    |> Enum.reduce_while({:ok, []}, fn spec, {:ok, acc} ->
      base_id = generate_id("job")
      collection_id = "collection_" <> base_id

      base_job = %AvatarJob{
        id: base_id,
        batch_id: batch_id,
        user_id: uid,
        status: :pending,
        kind: :base,
        prompt: spec.prompt,
        model: spec.model,
        reference_image: spec.reference_image,
        collection_id: collection_id,
        created_at: now,
        updated_at: now
      }

      case build_edit_jobs(
             spec.style_edits || [],
             base_id,
             collection_id,
             batch_id,
             uid,
             now,
             spec.model
           ) do
        {:ok, edit_jobs} ->
          {base_job, edit_jobs} = GachaRarity.assign_collection_jobs(base_job, edit_jobs, spec)
          {:cont, {:ok, acc ++ [base_job | edit_jobs]}}

        {:error, reason} ->
          {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, jobs} -> jobs
      error -> error
    end
  end

  defp build_edit_jobs(edits, base_id, collection_id, batch_id, uid, now, default_model) do
    assigned =
      edits
      |> sort_style_edits_topologically()
      |> Enum.map(fn edit -> {edit, generate_id("job")} end)

    style_id_to_job_id =
      Map.new(assigned, fn {edit, job_id} -> {edit.id, job_id} end)

    Enum.reduce_while(assigned, {:ok, []}, fn {edit, job_id}, {:ok, acc} ->
      case resolve_parent_job_id(edit, base_id, style_id_to_job_id) do
        {:ok, parent_job_id} ->
          job = %AvatarJob{
            id: job_id,
            batch_id: batch_id,
            user_id: uid,
            status: :waiting,
            kind: :edit,
            prompt: edit.prompt,
            model: edit.model || default_model,
            parent_job_id: parent_job_id,
            collection_id: collection_id,
            style_id: edit.id,
            style_tier: edit.tier,
            gacha_tier: edit.gacha_tier,
            created_at: now,
            updated_at: now
          }

          {:cont, {:ok, [job | acc]}}

        {:error, reason} ->
          {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, jobs} -> {:ok, Enum.reverse(jobs)}
      error -> error
    end
  end

  defp resolve_parent_job_id(edit, base_id, style_id_to_job_id) do
    case edit.parent_style_id do
      nil ->
        {:ok, base_id}

      parent_style_id ->
        case Map.fetch(style_id_to_job_id, parent_style_id) do
          {:ok, parent_job_id} -> {:ok, parent_job_id}
          :error -> {:error, :invalid_style_edits}
        end
    end
  end

  defp sort_style_edits_topologically(edits) do
    id_to_edit = Map.new(edits, fn edit -> {edit.id, edit} end)

    Enum.sort_by(edits, fn edit ->
      style_edit_depth(edit, id_to_edit, 0, MapSet.new())
    end)
  end

  defp style_edit_depth(%{parent_style_id: nil}, _id_to_edit, depth, _visited), do: depth

  defp style_edit_depth(%{parent_style_id: parent_id} = edit, id_to_edit, depth, visited) do
    if MapSet.member?(visited, edit.id) do
      depth
    else
      case Map.get(id_to_edit, parent_id) do
        nil -> depth + 1
        parent -> style_edit_depth(parent, id_to_edit, depth + 1, MapSet.put(visited, edit.id))
      end
    end
  end

  defp validate_model(nil), do: :ok

  defp validate_model(model) when is_binary(model) do
    if model in RequestLimits.allowed_models() do
      :ok
    else
      {:error, :invalid_model}
    end
  end

  defp validate_model(_model), do: {:error, :invalid_model}

  defp normalize_job_reference(nil), do: {:ok, nil}

  defp normalize_job_reference(reference_image) when is_binary(reference_image) do
    with {:ok, reference_image} <- normalize_reference_string(reference_image) do
      ensure_durable_reference(reference_image)
    end
  end

  defp normalize_job_reference(_reference_image), do: {:error, :invalid_reference_image}

  defp normalize_batch_reference(uid, batch_id, attrs) do
    attrs = attrs_map(attrs)
    reference_image = Map.get(attrs, "referenceImage") || Map.get(attrs, :reference_image)

    with {:ok, reference_image} <- normalize_reference_string(reference_image) do
      cond do
        is_nil(reference_image) ->
          {:ok, nil}

        remote_image?(reference_image) ->
          {:ok, reference_image}

        true ->
          case ImageStorage.store_avatar_image(reference_image, uid, "#{batch_id}-reference") do
            {:ok, stored_reference} -> ensure_durable_reference(stored_reference)
            {:error, reason} -> {:error, {:reference_image_storage_failed, reason}}
          end
      end
    end
  end

  @max_webhook_url_chars 2048

  defp normalize_webhook_url(attrs) do
    attrs = attrs_map(attrs)
    url = Map.get(attrs, "webhookUrl") || Map.get(attrs, :webhook_url)

    cond do
      is_nil(url) ->
        {:ok, nil}

      not is_binary(url) ->
        {:error, :invalid_webhook_url}

      true ->
        trimmed = String.trim(url)

        cond do
          trimmed == "" ->
            {:ok, nil}

          byte_size(trimmed) > @max_webhook_url_chars ->
            {:error, :invalid_webhook_url}

          valid_https_webhook?(trimmed) ->
            {:ok, trimmed}

          true ->
            {:error, :invalid_webhook_url}
        end
    end
  end

  defp valid_https_webhook?(%URI{scheme: "https", host: host}) when is_binary(host) and host != "",
    do: true

  defp valid_https_webhook?(url) when is_binary(url), do: valid_https_webhook?(URI.parse(url))
  defp valid_https_webhook?(_url), do: false

  defp validate_batch_reference(attrs) do
    attrs = attrs_map(attrs)
    reference_image = Map.get(attrs, "referenceImage") || Map.get(attrs, :reference_image)

    with {:ok, _reference_image} <- normalize_reference_string(reference_image) do
      :ok
    end
  end

  defp attrs_map(attrs) when is_map(attrs), do: attrs
  defp attrs_map(attrs) when is_list(attrs), do: Map.new(attrs)
  defp attrs_map(_attrs), do: %{}

  defp normalize_reference_string(nil), do: {:ok, nil}

  defp normalize_reference_string(reference_image) when is_binary(reference_image) do
    trimmed = String.trim(reference_image)

    cond do
      trimmed == "" -> {:ok, nil}
      byte_size(trimmed) > @max_reference_image_chars -> {:error, :reference_image_too_large}
      true -> {:ok, trimmed}
    end
  end

  defp normalize_reference_string(_reference_image), do: {:error, :invalid_reference_image}

  defp ensure_durable_reference(reference_image) do
    if durable_store?() and !remote_image?(reference_image) and
         byte_size(reference_image) > @max_durable_reference_image_chars do
      {:error, :reference_image_too_large}
    else
      {:ok, reference_image}
    end
  end

  defp durable_store?, do: store_impl() == AvatarBackend.Batches.Store.Firestore

  defp remote_image?("http://" <> _), do: true
  defp remote_image?("https://" <> _), do: true
  defp remote_image?(_), do: false

  defp validate_count(job_specs, limits) do
    count = length(job_specs)
    max_jobs = (limits || batch_limits()).max_jobs_per_batch

    cond do
      count == 0 -> {:error, :empty_batch}
      expanded_count(job_specs) > max_jobs -> {:error, :too_many_jobs}
      true -> :ok
    end
  end

  defp expanded_count(job_specs) do
    Enum.reduce(job_specs, 0, fn spec, count -> count + 1 + length(spec.style_edits || []) end)
  end

  defp whereis(batch_id) do
    case Registry.lookup(@registry, batch_id) do
      [{pid, _}] -> {:ok, pid}
      [] -> :error
    end
  end

  defp cancel_without_orchestrator(batch_id) do
    jobs = store_impl().list_jobs(batch_id)
    AvatarBackend.Batches.Scheduler.remove(Enum.map(jobs, & &1.id))

    cancelled =
      Enum.reduce(jobs, 0, fn
        %AvatarJob{status: status}, count when status in [:waiting, :pending, :dispatched] ->
          count + 1

        _job, count ->
          count
      end)

    Enum.each(jobs, fn
      %AvatarJob{status: :dispatched} = job ->
        CloudTasks.cancel(job.task_name)
        AvatarBackend.Batches.Scheduler.done(job)
        store_impl().update_job(job.id, %{status: :cancelled})

      %AvatarJob{status: status} = job when status in [:waiting, :pending, :dispatched] ->
        store_impl().update_job(job.id, %{status: :cancelled})

      _job ->
        :ok
    end)

    store_impl().update_batch(batch_id, %{
      status: :cancelled,
      cancelled_jobs: cancelled + count_existing(jobs, :cancelled),
      completed_jobs: count_existing(jobs, :completed),
      failed_jobs: count_existing(jobs, :failed)
    })
  end

  defp report_gate(%AvatarJob{} = job, event, attrs) do
    case store_impl().get_batch(job.batch_id) do
      {:ok, %Batch{status: :cancelled}} ->
        {:halt, absorb_cancelled_batch_report(job)}

      {:ok, %Batch{status: status}} when status in [:completed, :failed] ->
        {:halt, absorb_terminal_batch_report(job, status, event, attrs)}

      {:ok, %Batch{}} ->
        :continue

      :error ->
        :continue
    end
  end

  defp absorb_cancelled_batch_report(%AvatarJob{} = job) do
    {:ok, _updated} = store_impl().update_job(job.id, %{status: :cancelled})
    recompute_batch_progress(job.batch_id, :cancelled)
    AvatarBackend.Batches.Scheduler.done(job)
    {:ok, :ignored}
  end

  defp absorb_terminal_batch_report(%AvatarJob{} = job, batch_status, event, attrs) do
    {status, extra} = degraded_status(event, attrs)
    {:ok, _updated} = store_impl().update_job(job.id, Map.put(extra, :status, status))
    recompute_batch_progress(job.batch_id, batch_status)
    AvatarBackend.Batches.Scheduler.done(job)
    {:ok, :ignored}
  end

  defp degraded_report(%AvatarJob{} = job, event, attrs) do
    Logger.warning("Orchestrator gone for batch=#{job.batch_id}; degraded report job=#{job.id}")
    {status, extra} = degraded_status(event, attrs)
    {:ok, updated} = store_impl().update_job(job.id, Map.put(extra, :status, status))
    batch = update_degraded_batch(job.batch_id, event)

    name = "avatar_" <> Atom.to_string(event)
    Events.broadcast(Events.batch_topic(job.batch_id), name, AvatarJob.to_map(updated))
    Events.broadcast(Events.user_topic(job.user_id), name, AvatarJob.to_map(updated))
    maybe_release_degraded_slot(job, event)
    batch = maybe_advance_degraded_children(updated, event) || batch
    maybe_broadcast_degraded_progress(batch)
    {:ok, :degraded}
  end

  defp update_degraded_batch(batch_id, :started), do: get_batch_or_nil(batch_id)

  defp update_degraded_batch(batch_id, event) when event in [:completed, :failed] do
    recompute_batch_progress(batch_id)
  end

  defp recompute_batch_progress(batch_id, status_override \\ nil) do
    with {:ok, batch} <- store_impl().get_batch(batch_id) do
      jobs = list_jobs(batch_id)
      counts = job_counts(jobs)
      attrs = maybe_finish_batch(batch, counts, status_override)
      {:ok, updated} = store_impl().update_batch(batch_id, attrs)
      updated
    else
      _ -> nil
    end
  end

  defp maybe_finish_batch(_batch, attrs, status_override) when not is_nil(status_override) do
    Map.put(attrs, :status, status_override)
  end

  defp maybe_finish_batch(batch, attrs, _status_override) do
    projected = struct(batch, attrs)

    if Batch.finished?(projected) do
      Map.put(attrs, :status, finished_status(projected))
    else
      attrs
    end
  end

  defp finished_status(%Batch{total_jobs: total, failed_jobs: failed})
       when failed >= total and total > 0,
       do: :failed

  defp finished_status(_batch), do: :completed

  defp maybe_broadcast_degraded_progress(nil), do: :ok

  defp maybe_broadcast_degraded_progress(%Batch{} = batch) do
    payload = batch_progress_payload(batch)
    Events.broadcast(Events.batch_topic(batch.id), "batch_progress", payload)
    Events.broadcast(Events.user_topic(batch.user_id), "batch_progress", payload)

    if Batch.finished?(batch) do
      event = if batch.status == :failed, do: "batch_failed", else: "batch_completed"
      payload = batch_progress_payload(batch)
      Events.broadcast(Events.batch_topic(batch.id), event, payload)
      Events.broadcast(Events.user_topic(batch.user_id), event, payload)
      deliver_batch_webhook(batch, event, payload)
    end
  end

  defp maybe_release_degraded_slot(%AvatarJob{} = job, event)
       when event in [:completed, :failed] do
    AvatarBackend.Batches.Scheduler.done(job)
  end

  defp maybe_release_degraded_slot(_job, _event), do: :ok

  defp maybe_advance_degraded_children(%AvatarJob{} = parent, :completed) do
    if image_url_present?(parent.image_url) do
      parent.batch_id
      |> list_jobs()
      |> Enum.filter(&(&1.status == :waiting and &1.parent_job_id == parent.id))
      |> Enum.map(fn child ->
        {:ok, updated} =
          store_impl().update_job(child.id, %{status: :pending, reference_image: parent.image_url})

        %{job_id: updated.id, user_id: updated.user_id}
      end)
      |> AvatarBackend.Batches.Scheduler.enqueue()

      recompute_batch_progress(parent.batch_id)
    else
      fail_degraded_children(parent, "parent generation completed without an image")
    end
  end

  defp maybe_advance_degraded_children(%AvatarJob{} = parent, :failed) do
    fail_degraded_children(parent, "parent generation failed")
  end

  defp maybe_advance_degraded_children(_job, _event), do: :ok

  defp fail_degraded_children(%AvatarJob{} = parent, error) do
    parent.batch_id
    |> list_jobs()
    |> Enum.filter(&(&1.status == :waiting and &1.parent_job_id == parent.id))
    |> Enum.each(fn child ->
      {:ok, _updated} = store_impl().update_job(child.id, %{status: :failed, error: error})
    end)

    recompute_batch_progress(parent.batch_id)
  end

  defp get_batch_or_nil(batch_id) do
    case store_impl().get_batch(batch_id) do
      {:ok, batch} -> batch
      _ -> nil
    end
  end

  defp count_existing(jobs, status), do: Enum.count(jobs, &(&1.status == status))

  defp degraded_status(:started, _attrs), do: {:running, %{}}

  defp degraded_status(:completed, attrs),
    do: {:completed, %{image_url: attrs["imageUrl"] || attrs[:image_url]}}

  defp degraded_status(:failed, attrs),
    do: {:failed, %{error: attrs["error"] || attrs[:error] || "generation failed"}}

  defp image_url_present?(value) when is_binary(value), do: String.trim(value) != ""
  defp image_url_present?(_value), do: false

  defp generate_id(prefix) do
    prefix <> "_" <> Base.encode16(:crypto.strong_rand_bytes(12), case: :lower)
  end
end
