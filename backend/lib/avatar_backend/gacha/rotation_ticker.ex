defmodule AvatarBackend.Gacha.RotationTicker do
  @moduledoc """
  Publishes featured-banner countdown and rotation changes over PubSub.
  """
  use GenServer

  alias AvatarBackend.Gacha.{Broadcasts, Rotation}

  @tick_ms 1_000

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @impl true
  def init(_opts) do
    schedule_tick()
    {:ok, %{last_cycle_index: nil}}
  end

  @impl true
  def handle_info(:tick, state) do
    case Rotation.current_banner() do
      {:ok, banner} ->
        if state.last_cycle_index != nil and state.last_cycle_index != banner.cycle_index do
          Broadcasts.rotation_changed(banner)
        end

        Broadcasts.rotation_tick(banner)
        schedule_tick()
        {:noreply, %{state | last_cycle_index: banner.cycle_index}}

      _ ->
        schedule_tick()
        {:noreply, state}
    end
  end

  defp schedule_tick do
    Process.send_after(self(), :tick, @tick_ms)
  end
end
