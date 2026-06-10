defmodule AvatarBackend.Marketplace.Settler do
  @moduledoc """
  Periodically settles auctions whose end time has passed.

  Industry-standard pattern: listings close automatically; buyers do not need
  to trigger settlement manually.
  """
  use GenServer

  require Logger

  alias AvatarBackend.Marketplace

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @impl true
  def init(opts) do
    interval_ms = Keyword.get(opts, :interval_ms, default_interval_ms())
    schedule_tick(interval_ms)
    {:ok, %{interval_ms: interval_ms}}
  end

  @impl true
  def handle_info(:tick, %{interval_ms: interval_ms} = state) do
    case Marketplace.settle_due_auctions() do
      {:ok, %{settled: count}} when count > 0 ->
        Logger.info("Marketplace settler closed #{count} due auction(s)")

      _ ->
        :ok
    end

    schedule_tick(interval_ms)
    {:noreply, state}
  end

  defp schedule_tick(interval_ms) do
    Process.send_after(self(), :tick, interval_ms)
  end

  defp default_interval_ms do
    Application.get_env(:avatar_backend, :marketplace_settle_interval_ms, :timer.minutes(1))
  end
end
