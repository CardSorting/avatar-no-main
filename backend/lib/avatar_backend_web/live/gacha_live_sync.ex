defmodule AvatarBackendWeb.GachaLiveSync do
  @moduledoc false

  import Phoenix.Component, only: [assign: 2, assign: 3]
  import Phoenix.LiveView, only: [connected?: 1]

  alias AvatarBackend.Events
  alias AvatarBackend.Gacha.Broadcasts

  @highlight_ms 4_000

  def subscribe(socket) do
    if connected?(socket) do
      Events.subscribe(Broadcasts.activity_topic())
      Events.subscribe(Broadcasts.rotation_topic())
    end

    assign(socket, :highlight_pull_id, nil)
  end

  def handle_pull_collected(socket, %{pull: pull, stats: stats}) do
    recent_pulls = prepend_pull(Map.get(socket.assigns, :recent_pulls, []), pull)

    socket
    |> assign(:recent_pulls, recent_pulls)
    |> assign(:gacha_live_stats, stats)
    |> sync_forge_stats(stats)
    |> assign(:highlight_pull_id, pull.id)
    |> schedule_highlight_clear()
  end

  defp sync_forge_stats(socket, stats) do
    case Map.get(socket.assigns, :stats) do
      %{} = forge_stats ->
        assign(socket, :stats, %{
          forge_stats
          | remaining_collectibles: stats.cards_remaining,
            collected_collectibles: stats.total_cards - stats.cards_remaining
        })

      _ ->
        socket
    end
  end

  def handle_rotation_tick(socket, %{time_remaining: time_remaining, seconds_remaining: seconds_remaining, cycle_index: cycle_index}) do
    banner = socket.assigns[:banner] || socket.assigns[:rotation_banner]

    if banner do
      assign(socket, banner_key(socket), %{
        banner
        | cycle_index: cycle_index,
          seconds_remaining: seconds_remaining,
          time_remaining: time_remaining,
          time_remaining_label: time_remaining.label
      })
    else
      socket
    end
  end

  def handle_rotation_changed(socket, %{banner: banner}) do
    stats = Map.get(socket.assigns, :gacha_live_stats) || %{}

    socket
    |> assign(banner_key(socket), banner)
    |> assign(:gacha_live_stats, Map.put(stats, :featured_live, featured_live(banner)))
  end

  defp banner_key(%{assigns: %{banner: _}}), do: :banner
  defp banner_key(_), do: :rotation_banner

  defp featured_live(%{characters: characters}) do
    Enum.count(characters, &(not &1.exhausted))
  end

  defp featured_live(_), do: 0

  defp prepend_pull(pulls, pull, limit \\ 8) do
    [pull | Enum.reject(pulls, &(&1.id == pull.id))] |> Enum.take(limit)
  end

  defp schedule_highlight_clear(socket) do
    Process.send_after(self(), :clear_pull_highlight, @highlight_ms)
    socket
  end

  def clear_highlight(socket), do: assign(socket, :highlight_pull_id, nil)
end
