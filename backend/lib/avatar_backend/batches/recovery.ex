defmodule AvatarBackend.Batches.Recovery do
  @moduledoc """
  One-shot startup recovery for persisted batch orchestration state.

  The durable store may contain pending/running batches after a Phoenix restart.
  This process starts after the scheduler and orchestrator supervisor, restarts
  recoverable orchestrators, and then stays idle.
  """
  use GenServer

  require Logger

  alias AvatarBackend.Batches

  def start_link(_opts), do: GenServer.start_link(__MODULE__, :ok, name: __MODULE__)

  @impl true
  def init(:ok), do: {:ok, %{}, {:continue, :recover}}

  @impl true
  def handle_continue(:recover, state) do
    stats = Batches.recover_active_batches()
    Logger.info("Batch recovery complete: #{inspect(stats)}")
    {:noreply, state}
  end
end
