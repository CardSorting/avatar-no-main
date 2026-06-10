defmodule AvatarBackend.Batches.JobQueue do
  @moduledoc """
  Local durable-ish work queue backed by Erlang's `:queue`.

  The global `Scheduler` decides when jobs may run (concurrency caps). Once
  dispatched, jobs are handed to this queue, which drains pending work and runs
  each job in a supervised `Task` via `JobRunner`.
  """
  use GenServer

  require Logger

  alias AvatarBackend.Batches.AvatarJob
  alias AvatarBackend.Batches.JobRunner

  def start_link(opts \\ []) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc "Clears queued and running jobs. Intended for tests."
  def reset, do: GenServer.call(__MODULE__, :reset)

  @impl true
  def init(_opts) do
    Process.flag(:trap_exit, true)
    {:ok, %{queue: :queue.new(), running: %{}, task_refs: %{}}}
  end

  @impl true
  def handle_call(:reset, _from, _state) do
    {:reply, :ok, %{queue: :queue.new(), running: %{}, task_refs: %{}}}
  end

  @impl true
  def handle_call({:enqueue, %AvatarJob{} = job}, _from, state) do
    case queue_impl().enqueue(job) do
      :ok ->
        notify_test(job)
        state = %{state | queue: :queue.in(job, state.queue)}
        {:reply, {:ok, task_name(job)}, drain(state)}

      {:error, reason} ->
        {:reply, {:error, reason}, state}
    end
  end

  @impl true
  def handle_cast({:cancel, task_name}, state) do
    notify_cancel(task_name)

    job_id = job_id_from_task_name(task_name)
    state = drop_pending(state, job_id)
    state = stop_running(state, job_id)
    {:noreply, state}
  end

  @impl true
  def handle_info({:DOWN, ref, :process, _pid, _reason}, state) do
    case Map.pop(state.task_refs, ref) do
      {nil, _} ->
        {:noreply, state}

      {job_id, task_refs} ->
        running = Map.delete(state.running, job_id)
        {:noreply, drain(%{state | running: running, task_refs: task_refs})}
    end
  end

  defp drain(state) do
    if test_mode?() or map_size(state.running) >= max_workers() do
      state
    else
      case :queue.out(state.queue) do
        {{:value, %AvatarJob{} = job}, queue} ->
          state = %{state | queue: queue}
          start_job(state, job)

        {:empty, _} ->
          state
      end
    end
  end

  defp start_job(state, %AvatarJob{} = job) do
    {:ok, pid} =
      Task.start(fn ->
        try do
          JobRunner.run(job)
        rescue
          error ->
            Logger.error("Job #{job.id} crashed: #{Exception.message(error)}")
            AvatarBackend.Batches.report(job.id, :failed, %{"error" => "internal job error"})
        end
      end)

    ref = Process.monitor(pid)

    %{
      state
      | running: Map.put(state.running, job.id, pid),
        task_refs: Map.put(state.task_refs, ref, job.id)
    }
    |> drain()
  end

  defp drop_pending(state, job_id) when is_binary(job_id) do
    queue =
      state.queue
      |> :queue.to_list()
      |> Enum.reject(&(&1.id == job_id))
      |> :queue.from_list()

    %{state | queue: queue}
  end

  defp drop_pending(state, _), do: state

  defp stop_running(state, job_id) when is_binary(job_id) do
    task_refs = Enum.reject(state.task_refs, fn {_ref, id} -> id == job_id end) |> Map.new()
    %{state | running: Map.delete(state.running, job_id), task_refs: task_refs}
  end

  defp stop_running(state, _), do: state

  defp notify_test(%AvatarJob{} = job) do
    case Application.get_env(:avatar_backend, :job_queue_test_pid) do
      pid when is_pid(pid) -> send(pid, {:job_queued, job})
      _ -> :ok
    end
  end

  defp notify_cancel(task_name) do
    case Application.get_env(:avatar_backend, :job_queue_test_pid) do
      pid when is_pid(pid) -> send(pid, {:job_cancelled, task_name})
      _ -> :ok
    end
  end

  defp test_mode? do
    Application.get_env(:avatar_backend, :job_queue_manual_mode, false) or
      is_pid(Application.get_env(:avatar_backend, :job_queue_test_pid))
  end

  defp max_workers do
    cfg = Application.get_env(:avatar_backend, AvatarBackend.Batches, [])
    cfg[:max_global_concurrency] || 100
  end

  defp queue_impl, do: Application.get_env(:avatar_backend, :job_queue_impl, __MODULE__.Passthrough)

  defp task_name(%AvatarJob{id: id}), do: "local/" <> id

  defp job_id_from_task_name("local/" <> job_id), do: job_id
  defp job_id_from_task_name(_), do: nil

  defmodule Passthrough do
    @moduledoc false
    def enqueue(_job), do: :ok
  end
end
