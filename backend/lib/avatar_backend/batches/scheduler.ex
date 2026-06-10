defmodule AvatarBackend.Batches.Scheduler do
  @moduledoc """
  Global concurrency governor for avatar jobs.

  Holds a pending queue and enforces two limits before any Cloud Task is created:
  a global cap and a per-user cap (both configurable). A user at its limit does
  not block other users (jobs are skipped, not head-of-line blocked). As jobs
  reach a terminal state, orchestrators release slots (`done/1`) and the queue is
  drained again. Dispatched jobs are handed to the local `JobQueue`.

  This is the in-memory scheduling brain. State accounting is via casts to avoid
  reentrancy with orchestrators; `stats/0` is exposed for tests/observability.
  """
  use GenServer

  require Logger

  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.AvatarJob
  alias AvatarBackend.Batches.Queue

  def start_link(_opts), do: GenServer.start_link(__MODULE__, :ok, name: __MODULE__)

  @doc "Queues jobs for dispatch. Entries: `%{job_id: id, user_id: uid}`."
  def enqueue(entries) when is_list(entries), do: GenServer.cast(__MODULE__, {:enqueue, entries})

  @doc "Restores slot accounting for persisted dispatched/running jobs after restart."
  def restore_in_flight(jobs) when is_list(jobs) do
    entries = Enum.map(jobs, fn %AvatarJob{} = job -> %{job_id: job.id, user_id: job.user_id} end)
    GenServer.call(__MODULE__, {:restore_in_flight, entries})
  end

  @doc "Releases one in-flight slot for the user and drains the queue."
  def done(%AvatarJob{} = job), do: GenServer.cast(__MODULE__, {:done, job.user_id, job.id})
  def done(user_id) when is_binary(user_id), do: GenServer.cast(__MODULE__, {:done, user_id})

  @doc "Drops still-pending jobs from the queue (used on cancellation)."
  def remove(job_ids) when is_list(job_ids), do: GenServer.cast(__MODULE__, {:remove, job_ids})

  @doc "Current concurrency snapshot."
  def stats, do: GenServer.call(__MODULE__, :stats)

  @doc "Clears scheduler state. Intended for test isolation and local recovery drills."
  def reset, do: GenServer.call(__MODULE__, :reset)

  @impl true
  def init(:ok), do: {:ok, initial_state()}

  @impl true
  def handle_cast({:enqueue, entries}, state) do
    queue = Enum.reduce(entries, state.queue, fn entry, q -> :queue.in(entry, q) end)
    {:noreply, drain(%{state | queue: queue})}
  end

  def handle_cast({:done, user_id}, state) do
    {:noreply, drain(release(state, user_id))}
  end

  def handle_cast({:done, user_id, job_id}, state) do
    if MapSet.member?(state.in_flight, job_id) do
      state =
        state
        |> release(user_id)
        |> Map.update!(:in_flight, &MapSet.delete(&1, job_id))

      {:noreply, drain(state)}
    else
      {:noreply, drain(state)}
    end
  end

  def handle_cast({:remove, job_ids}, state) do
    set = MapSet.new(job_ids)

    queue =
      state.queue
      |> :queue.to_list()
      |> Enum.reject(fn entry -> MapSet.member?(set, entry.job_id) end)
      |> :queue.from_list()

    {:noreply, %{state | queue: queue}}
  end

  @impl true
  def handle_call({:restore_in_flight, entries}, _from, state) do
    state =
      Enum.reduce(entries, state, fn entry, st ->
        if MapSet.member?(st.in_flight, entry.job_id) do
          st
        else
          reserve(st, entry.user_id, entry.job_id)
        end
      end)

    {:reply, :ok, state}
  end

  def handle_call(:stats, _from, state) do
    {:reply,
     %{
       global: state.global,
       per_user: state.per_user,
       in_flight: MapSet.size(state.in_flight),
       queued: :queue.len(state.queue)
     }, state}
  end

  def handle_call(:reset, _from, _state) do
    {:reply, :ok, initial_state()}
  end

  defp initial_state,
    do: %{global: 0, per_user: %{}, in_flight: MapSet.new(), queue: :queue.new()}

  defp release(state, user_id) do
    per_user =
      case Map.get(state.per_user, user_id, 0) do
        n when n <= 1 -> Map.delete(state.per_user, user_id)
        n -> Map.put(state.per_user, user_id, n - 1)
      end

    %{state | global: max(state.global - 1, 0), per_user: per_user}
  end

  defp drain(state) do
    {max_global, max_per_user} = limits()
    entries = :queue.to_list(state.queue)

    {kept, state} =
      Enum.reduce(entries, {[], %{state | queue: :queue.new()}}, fn entry, {kept, st} ->
        cond do
          st.global >= max_global ->
            {[entry | kept], st}

          Map.get(st.per_user, entry.user_id, 0) >= max_per_user ->
            {[entry | kept], st}

          true ->
            case dispatch(entry) do
              {:counted, job_id} -> {kept, reserve(st, entry.user_id, job_id)}
              :skip -> {kept, st}
            end
        end
      end)

    %{state | queue: :queue.from_list(Enum.reverse(kept))}
  end

  # Returns :counted when a slot should be reserved (job dispatched, or dispatch
  # already existed after recovery). Dispatch failures are reported without
  # reserving a phantom slot.
  defp dispatch(entry) do
    case Batches.store_impl().get_job(entry.job_id) do
      {:ok, %AvatarJob{status: :pending} = job} ->
        case Batches.store_impl().update_job(job.id, %{status: :dispatched}) do
          {:ok, dispatched_job} ->
            enqueue_dispatched_job(dispatched_job)

          {:error, reason} ->
            Logger.error("Could not mark job=#{job.id} dispatched: #{inspect(reason)}")
            :skip
        end

      _ ->
        # Job no longer pending (cancelled or already advanced); do not reserve.
        :skip
    end
  end

  defp enqueue_dispatched_job(%AvatarJob{} = job) do
    case Queue.enqueue(job) do
      {:ok, task_name} ->
        case Batches.store_impl().update_job(job.id, %{task_name: task_name}) do
          {:ok, _job} ->
            :ok

          {:error, reason} ->
            Logger.warning("Could not persist task name for job=#{job.id}: #{inspect(reason)}")
        end

        {:counted, job.id}

      {:error, reason} ->
        Logger.error("Dispatch failed for job=#{job.id}: #{inspect(reason)}")
        Batches.report(job.id, :failed, %{error: "dispatch failed"})
        :skip
    end
  end

  defp reserve(state, user_id, job_id) do
    %{
      state
      | global: state.global + 1,
        per_user: Map.update(state.per_user, user_id, 1, &(&1 + 1)),
        in_flight: MapSet.put(state.in_flight, job_id)
    }
  end

  defp limits do
    cfg = Application.get_env(:avatar_backend, AvatarBackend.Batches)
    {cfg[:max_global_concurrency], cfg[:max_per_user_concurrency]}
  end
end
