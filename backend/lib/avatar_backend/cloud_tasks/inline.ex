defmodule AvatarBackend.CloudTasks.Inline do
  @moduledoc """
  Development/test Cloud Tasks adapter. Does not perform image generation. It
  records dispatches (optionally notifying a configured test pid) and returns a
  synthetic task name, so orchestration can be exercised without GCP. Worker
  callbacks are then driven manually (tests) or by a real worker (dev).
  """
  @behaviour AvatarBackend.CloudTasks

  require Logger

  alias AvatarBackend.Batches.AvatarJob

  @impl true
  def enqueue(%AvatarJob{} = job) do
    case Application.get_env(:avatar_backend, :cloud_tasks_test_pid) do
      pid when is_pid(pid) -> send(pid, {:cloud_task_enqueued, job})
      _ -> Logger.debug("[inline cloud tasks] enqueue job=#{job.id} batch=#{job.batch_id}")
    end

    {:ok, "inline/" <> job.id}
  end

  @impl true
  def cancel(task_name) do
    case Application.get_env(:avatar_backend, :cloud_tasks_test_pid) do
      pid when is_pid(pid) -> send(pid, {:cloud_task_cancelled, task_name})
      _ -> :ok
    end

    :ok
  end
end
