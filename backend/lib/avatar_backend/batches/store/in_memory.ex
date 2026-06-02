defmodule AvatarBackend.Batches.Store.InMemory do
  @moduledoc """
  In-memory batch/job store for development and tests. Serializes writes through
  a GenServer; reads are simple lookups. Not durable across restarts.
  """
  @behaviour AvatarBackend.Batches.Store

  use GenServer

  alias AvatarBackend.Batches.{AvatarJob, Batch}

  def start_link(_opts), do: GenServer.start_link(__MODULE__, %{}, name: __MODULE__)

  @impl AvatarBackend.Batches.Store
  def create_batch(%Batch{} = batch, jobs),
    do: GenServer.call(__MODULE__, {:create_batch, batch, jobs})

  @impl AvatarBackend.Batches.Store
  def get_batch(batch_id), do: GenServer.call(__MODULE__, {:get_batch, batch_id})

  @impl AvatarBackend.Batches.Store
  def get_job(job_id), do: GenServer.call(__MODULE__, {:get_job, job_id})

  @impl AvatarBackend.Batches.Store
  def list_recoverable_batches, do: GenServer.call(__MODULE__, :list_recoverable_batches)

  @impl AvatarBackend.Batches.Store
  def list_jobs(batch_id), do: GenServer.call(__MODULE__, {:list_jobs, batch_id})

  @impl AvatarBackend.Batches.Store
  def update_batch(batch_id, attrs),
    do: GenServer.call(__MODULE__, {:update_batch, batch_id, attrs})

  @impl AvatarBackend.Batches.Store
  def update_job(job_id, attrs), do: GenServer.call(__MODULE__, {:update_job, job_id, attrs})

  @doc "Clears all in-memory batches and jobs. Intended for tests and local recovery drills."
  def reset, do: GenServer.call(__MODULE__, :reset)

  @impl GenServer
  def init(_), do: {:ok, %{batches: %{}, jobs: %{}}}

  @impl GenServer
  def handle_call({:create_batch, batch, jobs}, _from, state) do
    jobs_map = Map.new(jobs, fn %AvatarJob{} = job -> {job.id, job} end)

    state =
      state
      |> put_in([:batches, batch.id], batch)
      |> update_in([:jobs], &Map.merge(&1, jobs_map))

    {:reply, :ok, state}
  end

  def handle_call({:get_batch, batch_id}, _from, state) do
    {:reply, fetch(state.batches, batch_id), state}
  end

  def handle_call({:get_job, job_id}, _from, state) do
    {:reply, fetch(state.jobs, job_id), state}
  end

  def handle_call(:list_recoverable_batches, _from, state) do
    batches =
      state.batches
      |> Map.values()
      |> Enum.filter(&(&1.status in [:pending, :running]))

    {:reply, batches, state}
  end

  def handle_call({:list_jobs, batch_id}, _from, state) do
    jobs = state.jobs |> Map.values() |> Enum.filter(&(&1.batch_id == batch_id))
    {:reply, jobs, state}
  end

  def handle_call({:update_batch, batch_id, attrs}, _from, state) do
    case Map.fetch(state.batches, batch_id) do
      {:ok, batch} ->
        updated = struct(batch, Map.put(attrs, :updated_at, DateTime.utc_now()))
        {:reply, {:ok, updated}, put_in(state, [:batches, batch_id], updated)}

      :error ->
        {:reply, {:error, :not_found}, state}
    end
  end

  def handle_call({:update_job, job_id, attrs}, _from, state) do
    case Map.fetch(state.jobs, job_id) do
      {:ok, job} ->
        updated = struct(job, Map.put(attrs, :updated_at, DateTime.utc_now()))
        {:reply, {:ok, updated}, put_in(state, [:jobs, job_id], updated)}

      :error ->
        {:reply, {:error, :not_found}, state}
    end
  end

  def handle_call(:reset, _from, _state) do
    {:reply, :ok, %{batches: %{}, jobs: %{}}}
  end

  defp fetch(map, key) do
    case Map.fetch(map, key) do
      {:ok, value} -> {:ok, value}
      :error -> :error
    end
  end
end
