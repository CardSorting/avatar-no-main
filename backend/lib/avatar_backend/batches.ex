defmodule AvatarBackend.Batches do
  @moduledoc """
  Batch orchestration context — the public API for creating, tracking, reporting
  on, and cancelling avatar batches. Controllers and channels call into here;
  business logic lives here and in the orchestration processes.
  """
  require Logger

  alias AvatarBackend.Batches.{AvatarJob, Batch, Orchestrator}
  alias AvatarBackend.Events

  @registry AvatarBackend.Batches.Registry
  @supervisor AvatarBackend.Batches.OrchestratorSupervisor

  # --- configuration accessors -------------------------------------------------

  def config, do: Application.get_env(:avatar_backend, __MODULE__, [])
  def store_impl, do: config()[:store]
  def cloud_tasks_impl, do: config()[:cloud_tasks]
  def max_jobs_per_batch, do: config()[:max_jobs_per_batch] || 100

  # --- batch lifecycle ---------------------------------------------------------

  @doc """
  Creates a batch and its jobs from a list of specs (`%{"prompt" => ..., "model" => ...}`),
  persists them, and starts the orchestrator. Returns `{:ok, batch}`.
  """
  def create_batch(uid, job_specs, attrs \\ %{}) when is_binary(uid) and is_list(job_specs) do
    with :ok <- validate_count(job_specs) do
      now = DateTime.utc_now()
      batch_id = generate_id("batch")
      reference_image = Map.get(attrs, "referenceImage") || Map.get(attrs, :reference_image)

      batch = %Batch{
        id: batch_id,
        user_id: uid,
        status: :pending,
        total_jobs: length(job_specs),
        reference_image: reference_image,
        created_at: now,
        updated_at: now
      }

      jobs =
        Enum.map(job_specs, fn spec ->
          %AvatarJob{
            id: generate_id("job"),
            batch_id: batch_id,
            user_id: uid,
            status: :pending,
            prompt: to_string(Map.get(spec, "prompt") || Map.get(spec, :prompt) || ""),
            model: Map.get(spec, "model") || Map.get(spec, :model),
            reference_image: Map.get(spec, "referenceImage") || Map.get(spec, :reference_image),
            created_at: now,
            updated_at: now
          }
        end)

      :ok = store_impl().create_batch(batch, jobs)

      case DynamicSupervisor.start_child(@supervisor, {Orchestrator, {batch, jobs}}) do
        {:ok, _pid} -> {:ok, batch}
        {:error, {:already_started, _pid}} -> {:ok, batch}
        {:error, reason} -> {:error, reason}
      end
    end
  end

  @doc "Fetches a batch by id."
  def get_batch(batch_id), do: store_impl().get_batch(batch_id)

  @doc "Lists the jobs of a batch."
  def list_jobs(batch_id), do: store_impl().list_jobs(batch_id)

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
      {:ok, %Batch{user_id: ^uid}} ->
        case whereis(batch_id) do
          {:ok, pid} ->
            Orchestrator.cancel(pid)

          :error ->
            store_impl().update_batch(batch_id, %{status: :cancelled})
        end

      {:ok, _other} ->
        {:error, :forbidden}

      :error ->
        {:error, :not_found}
    end
  end

  @doc """
  Reports a worker event for a job (`:started | :completed | :failed`). Routes to
  the batch's orchestrator; degrades to a direct store update + broadcast if the
  orchestrator is no longer running.
  """
  def report(job_id, event, attrs \\ %{}) when event in [:started, :completed, :failed] do
    case store_impl().get_job(job_id) do
      {:ok, %AvatarJob{} = job} ->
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

      :error ->
        {:error, :unknown_job}
    end
  end

  # --- helpers -----------------------------------------------------------------

  defp validate_count(job_specs) do
    count = length(job_specs)

    cond do
      count == 0 -> {:error, :empty_batch}
      count > max_jobs_per_batch() -> {:error, :too_many_jobs}
      true -> :ok
    end
  end

  defp whereis(batch_id) do
    case Registry.lookup(@registry, batch_id) do
      [{pid, _}] -> {:ok, pid}
      [] -> :error
    end
  end

  defp degraded_report(%AvatarJob{} = job, event, attrs) do
    Logger.warning("Orchestrator gone for batch=#{job.batch_id}; degraded report job=#{job.id}")
    {status, extra} = degraded_status(event, attrs)
    {:ok, updated} = store_impl().update_job(job.id, Map.put(extra, :status, status))

    name = "avatar_" <> Atom.to_string(event)
    Events.broadcast(Events.batch_topic(job.batch_id), name, AvatarJob.to_map(updated))
    Events.broadcast(Events.user_topic(job.user_id), name, AvatarJob.to_map(updated))
    {:ok, :degraded}
  end

  defp degraded_status(:started, _attrs), do: {:running, %{}}
  defp degraded_status(:completed, attrs), do: {:completed, %{image_url: attrs["imageUrl"]}}
  defp degraded_status(:failed, attrs), do: {:failed, %{error: attrs["error"] || "generation failed"}}

  defp generate_id(prefix) do
    prefix <> "_" <> Base.encode16(:crypto.strong_rand_bytes(12), case: :lower)
  end
end
