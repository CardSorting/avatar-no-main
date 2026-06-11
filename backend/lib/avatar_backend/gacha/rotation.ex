defmodule AvatarBackend.Gacha.Rotation do
  @moduledoc """
  Character collection catalog for the Forge.

  All collections are always visible. Sold-out cases stay in the catalog with
  a sold-out status; pulls are only allowed from collections with remaining stock.
  """
  alias AvatarBackend.Gacha.{Catalog, Pool, Stock}

  @doc "Returns the full collection catalog with stock status."
  def current_banner do
    case Catalog.load_index() do
      {:ok, index} ->
        roster = roster_characters(index.characters)
        {:ok, build_banner_payload(roster)}

      error ->
        error
    end
  end

  @doc "Character ids eligible for pulls (non-exhausted collections)."
  def active_character_ids do
    case current_banner() do
      {:ok, %{active_character_ids: ids}} -> MapSet.new(ids)
      _ -> MapSet.new()
    end
  end

  @doc "Returns available stock slots (no rotation filtering)."
  def filter_available_slots(slots) when is_list(slots), do: slots

  @doc "Counts remaining pull slots across all collections."
  def featured_pool_slots do
    Stock.available_slots() |> length()
  end

  @doc "Splits remaining seconds into countdown parts for UI display."
  def time_parts(seconds) when is_integer(seconds) and seconds >= 0 do
    days = div(seconds, 86_400)
    hours = div(rem(seconds, 86_400), 3600)
    minutes = div(rem(seconds, 3600), 60)
    secs = rem(seconds, 60)

    %{
      days: days,
      hours: hours,
      minutes: minutes,
      seconds: secs,
      label: format_duration(seconds),
      compact_label: format_compact_duration(seconds)
    }
  end

  defp build_banner_payload(roster) do
    characters = enrich_characters(roster)
    active_ids = Enum.reject(characters, & &1.exhausted) |> Enum.map(& &1.id)
    live_count = length(active_ids)
    total_slots = featured_pool_slots()
    spotlight = spotlight_character(characters)

    %{
      headline: "Character Collections",
      subheadline:
        "Browse every sealed case in the catalog. Open packs from any collection with stock remaining.",
      featured_category: spotlight && spotlight.category,
      spotlight_character_id: spotlight && spotlight.id,
      spotlight_character_name: spotlight && spotlight.name,
      cycle_index: 0,
      cycle_total: 1,
      cycle_label: "All collections",
      per_cycle: length(roster),
      roster_size: length(roster),
      starts_at: nil,
      ends_at: nil,
      seconds_remaining: 0,
      time_remaining: time_parts(0),
      time_remaining_label: "",
      characters: characters,
      active_character_ids: active_ids,
      upcoming: [],
      waiting: [],
      schedule: [],
      pool_summary: %{
        featured_slots: total_slots,
        featured_slots_label: pool_slots_label(total_slots),
        off_rotation_slots: 0,
        off_rotation_slots_label: "No off-banner cards remain"
      },
      pull_summary: %{
        live_collections: live_count,
        featured_collections: length(characters),
        featured_slots: total_slots,
        off_rotation_slots: 0,
        can_pull: live_count > 0 and total_slots > 0,
        status_label: pull_status_label(live_count, length(characters), total_slots),
        odds_label: odds_label(total_slots, spotlight),
        rate_table: Pool.rate_table(),
        effective_rates: catalog_effective_rates(active_ids)
      },
      upcoming_starts_label: nil
    }
  end

  defp pool_slots_label(0), do: "No cards left in the pool"
  defp pool_slots_label(1), do: "1 card left in the pool"
  defp pool_slots_label(n), do: "#{n} cards left in the pool"

  defp pull_status_label(live_count, total_count, total_slots) do
    cond do
      live_count > 0 and total_slots > 0 ->
        "#{live_count} of #{total_count} collections have stock"

      total_slots > 0 ->
        "All collections are sold out"

      true ->
        "Every sealed case has been fully opened"
    end
  end

  defp catalog_effective_rates(active_ids) do
    case Catalog.load_index() do
      {:ok, index} ->
        active_set = MapSet.new(active_ids)

        slots =
          Stock.available_slots()
          |> Enum.filter(fn {character_id, _} ->
            MapSet.member?(active_set, character_id)
          end)

        index
        |> then(fn loaded ->
          Pool.preview_slots(loaded, slots,
            featured_category: nil,
            spotlight_character_id: nil
          )
        end)
        |> Pool.effective_rates()

      _ ->
        %{slot_count: 0}
    end
  end

  defp odds_label(0, _spotlight), do: "No cards left in the pool"

  defp odds_label(_total_slots, spotlight) do
    rates = Pool.rate_table()
    spotlight_name = if spotlight, do: spotlight.name, else: "featured collections"

    "Weighted rates: #{rates.label} · Spotlight rate-up on #{spotlight_name}" <>
      " · SR+ floor every 10 pulls · Spark SSR every 10 pulls"
  end

  defp spotlight_character(characters) do
    Enum.find(characters, &(!&1.exhausted)) || List.first(characters)
  end

  defp roster_characters(characters) do
    characters
    |> Enum.sort_by(& &1.id)
    |> Enum.map(fn character ->
      remaining = Stock.character_remaining(character.id)
      capacity = Stock.character_capacity(character.id)

      %{
        id: character.id,
        name: character.name,
        category: character.category,
        image_url: Catalog.portrait_url(character),
        remaining: remaining,
        capacity: capacity,
        exhausted: remaining == 0,
        stock_label: stock_label(remaining, capacity),
        stock_percent: stock_percent(remaining, capacity)
      }
    end)
  end

  defp stock_percent(_remaining, 0), do: 0.0

  defp stock_percent(remaining, capacity) do
    Float.round(remaining / capacity * 100, 1)
  end

  defp enrich_characters(characters) do
    Enum.map(characters, fn character ->
      status = if character.exhausted, do: "sold_out", else: "live"

      status_label =
        case status do
          "live" -> "Available"
          "sold_out" -> "Sold out"
        end

      Map.merge(character, %{status: status, status_label: status_label, role: :catalog})
    end)
  end

  defp stock_label(0, capacity), do: "Case empty · 0 of #{capacity} cards"
  defp stock_label(remaining, capacity), do: "#{remaining} of #{capacity} cards left"

  defp format_duration(seconds) when seconds < 60, do: "#{seconds}s"

  defp format_duration(seconds) when seconds < 3600 do
    minutes = div(seconds, 60)
    secs = rem(seconds, 60)
    if secs > 0, do: "#{minutes}m #{secs}s", else: "#{minutes}m"
  end

  defp format_duration(seconds) when seconds < 86_400 do
    hours = div(seconds, 3600)
    minutes = div(rem(seconds, 3600), 60)
    cond do
      minutes > 0 -> "#{hours}h #{minutes}m"
      true -> "#{hours}h"
    end
  end

  defp format_duration(seconds) do
    days = div(seconds, 86_400)
    hours = div(rem(seconds, 86_400), 3600)
    minutes = div(rem(seconds, 3600), 60)

    parts =
      ["#{days}d", if(hours > 0, do: "#{hours}h"), if(minutes > 0, do: "#{minutes}m")]
      |> Enum.reject(&is_nil/1)

    Enum.join(parts, " ")
  end

  defp format_compact_duration(seconds) when seconds >= 86_400 do
    days = div(seconds, 86_400)
    hours = div(rem(seconds, 86_400), 3600)
    "#{pad2(days)}d #{pad2(hours)}h"
  end

  defp format_compact_duration(seconds) when seconds >= 3600 do
    hours = div(seconds, 3600)
    minutes = div(rem(seconds, 3600), 60)
    "#{pad2(hours)}h #{pad2(minutes)}m"
  end

  defp format_compact_duration(seconds) do
    minutes = div(seconds, 60)
    secs = rem(seconds, 60)
    "#{pad2(minutes)}m #{pad2(secs)}s"
  end

  defp pad2(value), do: value |> Integer.to_string() |> String.pad_leading(2, "0")
end
