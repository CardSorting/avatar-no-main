defmodule AvatarBackendWeb.GachaLiveSync do
  @moduledoc """
  PubSub → assign bridge for gacha discovery surfaces (landing, forge, marketplace).

  Server assigns are the source of truth. Hooks only drive countdown timers on
  `phx-update="ignore"` faces; pull feeds and stat strips render from `@assigns`.
  """

  import Phoenix.Component, only: [assign: 3]
  import Phoenix.LiveView, only: [connected?: 1, put_flash: 3]

  alias AvatarBackend.Events
  alias AvatarBackend.Gacha
  alias AvatarBackend.Gacha.Broadcasts
  alias AvatarBackend.Marketplace
  alias AvatarBackendWeb.LiveUiSync

  def subscribe(socket) do
    if connected?(socket) do
      Events.subscribe(Broadcasts.activity_topic())
      Events.subscribe(Broadcasts.rotation_topic())
    end

    socket
  end

  def handle_pull_collected(socket, %{pull: pull, stats: stats}) do
    limit = LiveUiSync.recent_pulls_limit(socket.assigns)
    recent_pulls = prepend_pull(Map.get(socket.assigns, :recent_pulls, []), pull, limit)

    socket
    |> assign(:recent_pulls, recent_pulls)
    |> assign(:gacha_live_stats, stats)
    |> refresh_rotation_banner()
    |> sync_forge_stats(stats)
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
    stats = Gacha.live_stats() |> Map.put(:featured_live, featured_live(banner))

    socket
    |> assign(banner_key(socket), banner)
    |> assign(:gacha_live_stats, stats)
  end

  defp banner_key(%{assigns: %{banner: _}}), do: :banner
  defp banner_key(_), do: :rotation_banner

  defp featured_live(%{characters: characters}) do
    Enum.count(characters, &(not &1.exhausted))
  end

  defp featured_live(_), do: 0

  defp refresh_rotation_banner(socket) do
    if rotation_banner_assign?(socket) do
      case LiveUiSync.unwrap_rotation_banner(Gacha.rotation_banner()) do
        banner when is_map(banner) ->
          stats =
            case Map.get(socket.assigns, :gacha_live_stats) do
              %{} = existing -> Map.put(existing, :featured_live, featured_live(banner))
              _ -> Map.put(Gacha.live_stats(), :featured_live, featured_live(banner))
            end

          socket
          |> assign(banner_key(socket), banner)
          |> assign(:gacha_live_stats, stats)

        nil ->
          socket
      end
    else
      socket
    end
  end

  defp rotation_banner_assign?(socket) do
    assigns = socket.assigns
    Map.has_key?(assigns, :banner) or Map.has_key?(assigns, :rotation_banner)
  end

  defp prepend_pull(pulls, pull, limit) do
    [pull | Enum.reject(pulls, &(&1.id == pull.id))] |> Enum.take(limit)
  end

  def clear_highlight(socket), do: socket
end
