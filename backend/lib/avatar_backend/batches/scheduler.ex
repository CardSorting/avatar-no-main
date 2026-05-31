defmodule AvatarBackend.Batches.Scheduler do
  @moduledoc """
  Global concurrency governor for avatar jobs.

  Holds a pending queue and enforces two limits before any Cloud Task is created:
  a global cap and a per-user cap (both configurable). A user at its limit does
  not block other users (jobs are skipped, not head-of-line blocked). As jobs
  reach a terminal state, orchestrators release slots (`done/1`) and the queue is
  drained again.

  This is the in-memory scheduling brain. State accounting is via casts to avoid
  reentrancy with orchestrators; `stats/0` is exposed for tests/observability.
  """
  use GenServer

  require Logger

  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.AvatarJob
  alias AvatarBackend.CloudTasks

  def start_link(_opts), do: GenServer.start_link(__MODULE__, :ok, name: __MODULE__)

  @doc "Queues jobs for dispatch. Entries: `%{job_id: id, user_id: uid}`."
  def enqueue(entries) when is_list(entries), do: GenServer.cast(__MODULE__, {:enqueue, entries})

  @doc "Releases one in-flight slot for the user and drains the queue."
  def done(user_id) when is_binary(user_id), do: GenServer.cast(__MODULE__, {:done, user_id})

  @doc "Drops still-pending jobs from the queue (used on cancellation)."
  def remove(job_ids) when is_list(job_ids), do: GenServer.cast(__MODULE__, {:remove, job_ids})

  @doc "Current concurrency snapshot."
  def stats, do: GenServer.call(__MODULE__, :stats)

  @impl true
  def init(:ok), do: {:ok, %{global: 0, per_user: %{}, queue: :queue.new()}}

  @impl true
  def handle_cast({:enqueue, entries}, state) do
    queue = Enum.reduce(entries, state.queue, fn entry, q -> :queue.in(entry, q) end)
    {:noreply, drain(%{state | queue: queue})}
  end

  def handle_cast({:done, user_id}, state) do
    per_user =
      case Map.get(state.per_user, user_id, 0) do
        n when n <= 1 -> Map.delete(state.per_user, user_id)
        n -> Map.put(state.per_user, user_id, n - 1)
      end

    {:noreply, drain(%{state | global: max(state.global - 1, 0), per_user: per_user})}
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
  def handle_call(:stats, _from, state) do
    {:reply, %{global: state.global, per_user: state.per_user, queued: :queue.len(state.queue)}, state}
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
              :counted -> {kept, reserve(st, entry.user_id)}
              :skip -> {kept, st}
            end
        end
      end)

    %{state | queue: :queue.from_list(Enum.reverse(kept))}
  end

  # Returns :counted when a slot should be reserved (job dispatched, or dispatch
  # failed and was reported as failed — which releases the slot via done/1).
  defp dispatch(entry) do
    case Batches.store_impl().get_job(entry.job_id) do
      {:ok, %AvatarJob{status: :pending} = job} ->
        case CloudTasks.enqueue(job) do
          {:ok, task_name} ->
            Batches.store_impl().update_job(job.id, %{status: :dispatched, task_name: task_name})
            :counted

          {:error, reason} ->
            Logger.error("Dispatch failed for job=#{job.id}: #{inspect(reason)}")
            Batches.report(job.id, :failed, %{error: "dispatch failed"})
            :counted
        end

      _ ->
        # Job no longer pending (cancelled or already advanced); do not reserve.
        :skip
    end
  end

  defp reserve(state, user_id) do
    %{
      state
      | global: state.global + 1,
        per_user: Map.update(state.per_user, user_id, 1, &(&1 + 1))
    }
  end

  defp limits do
    cfg = Application.get_env(:avatar_backend, AvatarBackend.Batches)
    {cfg[:max_global_concurrency], cfg[:max_per_user_concurrency]}
  end
end
