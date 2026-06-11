defmodule AvatarBackendWeb.GachaLiveSync do
  @moduledoc false

  import Phoenix.Component, only: [assign: 3]
  import Phoenix.LiveView, only: [connected?: 1, put_flash: 3, push_event: 3]

  alias AvatarBackend.Events
  alias AvatarBackend.Gacha
  alias AvatarBackend.Gacha.{Broadcasts, Presenter}
  alias AvatarBackend.Marketplace

  def subscribe(socket) do
    if connected?(socket) do
      Events.subscribe(Broadcasts.activity_topic())
      Events.subscribe(Broadcasts.rotation_topic())
    end

    socket
  end

  def handle_pull_collected(socket, %{pull: pull, stats: stats}) do
    recent_pulls = prepend_pull(Map.get(socket.assigns, :recent_pulls, []), pull)

    socket
    |> assign(:recent_pulls, recent_pulls)
    |> assign(:gacha_live_stats, stats)
    |> sync_forge_stats(stats)
    |> push_pull_events(pull, stats)
    |> maybe_refresh_owner_collection(pull)
  end

  defp maybe_refresh_owner_collection(socket, pull) do
    uid = socket.assigns[:user_id]
    owner_uid = Map.get(pull, :owner_uid)

    if is_binary(uid) and owner_uid == uid do
      name = Map.get(pull, :display_name) || "Your avatar"

      socket
      |> assign(:collection, Gacha.collection(uid))
      |> assign_inventory_summary(uid)
      |> put_flash(:info, "#{name} is ready — view it in My avatars or list it on the marketplace.")
    else
      socket
    end
  end

  defp assign_inventory_summary(socket, uid) do
    case Marketplace.collection_summary(uid) do
      {:ok, summary} -> assign(socket, :inventory_summary, summary)
      _ -> socket
    end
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

  defp push_pull_events(socket, pull, stats) do
    if connected?(socket) do
      [pull_json] = Presenter.recent_pulls([pull])

      push_event(socket, "gacha_pull_collected", %{
        pull: pull_json,
        stats: Presenter.live_stats(stats)
      })
    else
      socket
    end
  end

  def clear_highlight(socket), do: socket
end
