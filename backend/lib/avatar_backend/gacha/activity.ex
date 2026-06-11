defmodule AvatarBackend.Gacha.Activity do
  @moduledoc """
  Public recent-pull activity feed for discovery surfaces.
  """
  alias AvatarBackend.Gacha.{Catalog, Registry, Rotation}

  @doc "Returns the most recent community pulls, newest first."
  def recent_pulls(limit \\ 8) when is_integer(limit) and limit > 0 do
    Registry.list_recent_collected(limit)
    |> Enum.map(&enrich_entry/1)
  end

  @doc "Enriches a registry entry for feeds and realtime broadcasts."
  def enrich_entry(entry) when is_map(entry) do
    enrich_pull(entry, featured_character_ids())
  end

  @doc "Summary counters for landing and forge hero stats."
  def live_stats do
    stats = Catalog.stats()
    banner = rotation_snapshot()

    %{
      cards_remaining: stats.remaining_collectibles,
      total_cards: stats.total_collectibles,
      characters: stats.total_characters,
      featured_live: banner_featured_live(banner),
      pulls_today: pulls_in_last_hours(24)
    }
  end

  defp enrich_pull(entry, featured_ids) do
    %{
      id: entry.collectible_id,
      owner_uid: entry.owner_uid,
      character_id: entry.character_id,
      variation_id: entry.variation_id,
      display_name: entry.display_name || "#{entry.character_name} — #{entry.variation_name}",
      character_name: entry.character_name,
      variation_name: entry.variation_name,
      image_url: entry.image_url || portrait_url(entry.character_id),
      collected_at: datetime_to_iso(entry.collected_at),
      time_ago_label: time_ago_label(entry.collected_at),
      featured_pull: MapSet.member?(featured_ids, entry.character_id)
    }
  end

  defp featured_character_ids do
    case Rotation.current_banner() do
      {:ok, %{active_character_ids: ids}} -> MapSet.new(ids)
      _ -> MapSet.new()
    end
  end

  defp rotation_snapshot do
    case Rotation.current_banner() do
      {:ok, banner} -> banner
      _ -> nil
    end
  end

  defp banner_featured_live(nil), do: 0

  defp banner_featured_live(%{characters: characters}) do
    Enum.count(characters, &(&1.status == "live"))
  end

  defp pulls_in_last_hours(hours) do
    cutoff = DateTime.add(DateTime.utc_now(), -hours * 3600, :second)

    Registry.list_recent_collected(500)
    |> Enum.count(fn entry ->
      case entry.collected_at do
        %DateTime{} = at -> DateTime.compare(at, cutoff) != :lt
        _ -> false
      end
    end)
  end

  defp portrait_url(character_id) do
    case Catalog.load_index() do
      {:ok, %{characters: characters}} ->
        case Enum.find(characters, &(&1.id == character_id)) do
          nil -> nil
          meta -> Catalog.portrait_url(meta)
        end

      _ ->
        nil
    end
  end

  defp datetime_to_iso(%DateTime{} = dt), do: DateTime.to_iso8601(dt)
  defp datetime_to_iso(_), do: nil

  defp time_ago_label(%DateTime{} = at) do
    seconds = max(DateTime.diff(DateTime.utc_now(), at, :second), 0)

    cond do
      seconds < 60 -> "just now"
      seconds < 3600 -> "#{div(seconds, 60)}m ago"
      seconds < 86_400 -> "#{div(seconds, 3600)}h ago"
      true -> "#{div(seconds, 86_400)}d ago"
    end
  end

  defp time_ago_label(_), do: "recently"
end
