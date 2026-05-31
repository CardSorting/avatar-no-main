defmodule AvatarBackend.CloudTasks do
  @moduledoc """
  Dispatch boundary to Google Cloud Tasks.

  Phoenix decides *when* to enqueue (concurrency/scheduling); Cloud Tasks owns
  durable execution, retries and worker invocation. One task is created per
  `AvatarJob`, targeting the EXTERNAL image worker (never Phoenix). The worker
  reports results back to Phoenix via authenticated callbacks.

  Implementations: `CloudTasks.Inline` (dev/test) and `CloudTasks.Google` (prod).
  """
  alias AvatarBackend.Batches.AvatarJob

  @callback enqueue(AvatarJob.t()) :: {:ok, task_name :: String.t()} | {:error, term()}
  @callback cancel(task_name :: String.t()) :: :ok | {:error, term()}

  def impl, do: Application.get_env(:avatar_backend, AvatarBackend.Batches)[:cloud_tasks]

  @doc "Enqueues a durable task for the given job via the configured adapter."
  def enqueue(%AvatarJob{} = job), do: impl().enqueue(job)

  @doc "Best-effort cancellation of a not-yet-started task."
  def cancel(task_name) when is_binary(task_name), do: impl().cancel(task_name)
  def cancel(_), do: :ok
end
