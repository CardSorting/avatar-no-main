defmodule AvatarBackend.Batches.Queue do
  @moduledoc """
  Local job queue facade. Dispatched avatar jobs are enqueued and processed in-process.
  """
  alias AvatarBackend.Batches.AvatarJob
  alias AvatarBackend.Batches.JobQueue

  @doc "Enqueues a job for local processing. Returns a stable queue reference."
  def enqueue(%AvatarJob{} = job), do: GenServer.call(JobQueue, {:enqueue, job})

  @doc "Best-effort cancellation of a queued or running job."
  def cancel(task_name) when is_binary(task_name) do
    GenServer.cast(JobQueue, {:cancel, task_name})
    :ok
  end

  def cancel(_), do: :ok
end
