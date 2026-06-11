defmodule AvatarBackend.Gacha.Rotation do
  @moduledoc """
  Timed character collection banner cycles.

  Mirrors familiar gacha-shop patterns: a limited-time featured banner (default
  3 characters per cycle from the same collection category), countdown to the
  next rotation, and a preview of upcoming featured characters.
  """
  alias AvatarBackend.Gacha.{Catalog, Pool, Stock}

  @doc "Number of character collections featured per banner cycle."
  def per_cycle do
    Application.get_env(:avatar_backend, :gacha_rotation_per_cycle, 3)
  end

  @doc "Seconds each banner cycle remains active before rotating."
  def cycle_duration_seconds do
    Application.get_env(:avatar_backend, :gacha_rotation_duration_seconds, 24 * 3600)
  end

  @doc "Returns the active banner cycle with featured characters and expiry."
  def current_banner do
    case Catalog.load_index() do
      {:ok, index} ->
        now = DateTime.utc_now()
        roster = roster_characters(index.characters)
        groups = category_rotation_groups(roster)
        cycle = cycle_state(groups, now)

        {:ok, build_banner_payload(roster, groups, cycle)}

      error ->
        error
    end
  end

  @doc "Character ids eligible for pulls during the current banner cycle."
  def active_character_ids do
    case current_banner() do
      {:ok, %{active_character_ids: ids}} -> MapSet.new(ids)
      _ -> MapSet.new()
    end
  end

  @doc "Filters available stock slots to the current rotation."
  def filter_available_slots(slots) when is_list(slots) do
    active = active_character_ids()
    Enum.filter(slots, fn {character_id, _variation_id} -> MapSet.member?(active, character_id) end)
  end

  @doc "Counts remaining pull slots in the current featured banner."
  def featured_pool_slots do
    active_character_ids() |> then(&count_featured_slots/1)
  end

  defp count_featured_slots(active_ids) when is_map(active_ids) do
    Stock.available_slots()
    |> Enum.count(fn {character_id, _} -> MapSet.member?(active_ids, character_id) end)
  end

  defp count_off_rotation_slots(featured_ids) when is_map(featured_ids) do
    Stock.available_slots()
    |> Enum.count(fn {character_id, _} -> not MapSet.member?(featured_ids, character_id) end)
  end

  defp pull_status_label(live_count, featured_count, featured_slots, off_rotation_slots) do
    cond do
      live_count > 0 and featured_slots > 0 ->
        "#{live_count} of #{featured_count} collections have stock"

      live_count > 0 ->
        "Featured collections are tapped out — wait for the next banner"

      off_rotation_slots > 0 ->
        "Featured cases are empty — #{off_rotation_slots} cards remain in other collections (not pullable until they rotate in). Browse all cases or wait for the next banner"

      true ->
        "Featured banner sold out — check when the next rotation starts"
    end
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

  defp build_banner_payload(roster, groups, cycle) do
    featured = enrich_characters(cycle.featured, :featured)
    upcoming = upcoming_characters(groups, cycle)
    waiting = waiting_characters(roster, groups, cycle)
    featured_category = featured_category_label(cycle.featured)
    spotlight_character_id = spotlight_character_id(cycle.featured)

    live_count = Enum.count(featured, &(not &1.exhausted))
    featured_ids = MapSet.new(cycle.featured, & &1.id)
    featured_slots = count_featured_slots(featured_ids)
    off_rotation_slots = count_off_rotation_slots(featured_ids)

    %{
      headline: "Limited-Time Banner",
      subheadline:
        "Open packs from featured collections only until the timer ends." <>
          featured_category_subheadline(featured_category),
      featured_category: featured_category,
      spotlight_character_id: spotlight_character_id,
      spotlight_character_name: spotlight_character_name(cycle.featured),
      cycle_index: cycle.index,
      cycle_total: cycle.total_cycles,
      cycle_label: "Banner #{cycle.index + 1} of #{cycle.total_cycles}",
      per_cycle: per_cycle(),
      roster_size: length(roster),
      starts_at: DateTime.to_iso8601(cycle.starts_at),
      ends_at: DateTime.to_iso8601(cycle.ends_at),
      seconds_remaining: cycle.seconds_remaining,
      time_remaining: time_parts(cycle.seconds_remaining),
      time_remaining_label: format_duration(cycle.seconds_remaining),
      characters: featured,
      active_character_ids: Enum.map(featured, & &1.id),
      upcoming: enrich_characters(upcoming, :upcoming),
      waiting: enrich_characters(waiting, :waiting),
      schedule:
        build_schedule(
          groups,
          cycle.total_cycles,
          cycle.index,
          cycle.seconds_remaining,
          cycle_duration_seconds()
        ),
      pool_summary: %{
        featured_slots: featured_slots,
        featured_slots_label: pool_slots_label(featured_slots),
        off_rotation_slots: off_rotation_slots,
        off_rotation_slots_label: off_rotation_slots_label(off_rotation_slots)
      },
      pull_summary: %{
        live_collections: live_count,
        featured_collections: length(featured),
        featured_slots: featured_slots,
        off_rotation_slots: off_rotation_slots,
        can_pull: live_count > 0 and featured_slots > 0,
        status_label:
          pull_status_label(live_count, length(featured), featured_slots, off_rotation_slots),
        odds_label: odds_label(featured_slots, featured_category, spotlight_character_id),
        rate_table: Pool.rate_table(),
        effective_rates:
          banner_effective_rates(
            featured_category,
            spotlight_character_id,
            featured_ids
          )
      },
      upcoming_starts_label:
        if(cycle.seconds_remaining > 0,
          do: "Next banner starts in #{format_duration(cycle.seconds_remaining)}",
          else: "Next banner starts now"
        )
    }
  end

  defp pool_slots_label(0), do: "No cards left in featured pool"
  defp pool_slots_label(1), do: "1 card left in featured pool"
  defp pool_slots_label(n), do: "#{n} cards left in featured pool"

  defp odds_label(featured_slots, _featured_category, _spotlight) when featured_slots <= 0,
    do: "No featured cards left in this banner"

  defp banner_effective_rates(featured_category, spotlight_character_id, featured_ids) do
    case Catalog.load_index() do
      {:ok, index} ->
        slots =
          Stock.available_slots()
          |> Enum.filter(fn {character_id, _} ->
            MapSet.member?(featured_ids, character_id)
          end)

        index
        |> then(fn loaded ->
          Pool.preview_slots(loaded, slots,
            featured_category: featured_category,
            spotlight_character_id: spotlight_character_id
          )
        end)
        |> Pool.effective_rates()

      _ ->
        %{slot_count: 0}
    end
  end

  defp odds_label(_featured_slots, featured_category, spotlight_character_id) do
    rates = Pool.rate_table()
    spotlight = spotlight_label(spotlight_character_id)

    "Weighted rates: #{rates.label} · #{category_label(featured_category)} banner" <>
      " · Spotlight rate-up on #{spotlight} · SR+ floor every 10 pulls · Spark SSR every 10 pulls"
  end

  defp spotlight_character_id([%{id: id} | _]), do: id
  defp spotlight_character_id(_), do: nil

  defp spotlight_character_name([%{name: name} | _]), do: name
  defp spotlight_character_name(_), do: nil

  defp spotlight_label(nil), do: "featured lead"
  defp spotlight_label(id), do: String.replace(id, "_", " ") |> String.capitalize()

  defp category_label(nil), do: "this banner"
  defp category_label(category), do: category |> String.replace("_", " ") |> String.capitalize()

  defp off_rotation_slots_label(0), do: "No off-banner cards remain"
  defp off_rotation_slots_label(1), do: "1 card left in off-banner collections"
  defp off_rotation_slots_label(n), do: "#{n} cards left in off-banner collections"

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

  defp enrich_characters(characters, role) do
    Enum.map(characters, fn character ->
      status =
        case {role, character.exhausted} do
          {:featured, true} -> "sold_out"
          {:featured, false} -> "live"
          {:upcoming, _} -> "upcoming"
          {:waiting, _} -> "waiting"
        end

      status_label =
        case status do
          "live" -> "Live now"
          "sold_out" -> "Sold out"
          "upcoming" -> "Up next"
          "waiting" -> "Later rotation"
        end

      Map.merge(character, %{status: status, status_label: status_label, role: role})
    end)
  end

  defp upcoming_characters(groups, cycle) do
    next_index = rem(cycle.index + 1, cycle.total_cycles)
    Enum.at(groups, next_index, [])
  end

  defp waiting_characters(roster, groups, cycle) do
    active_ids =
      cycle.featured
      |> Enum.map(& &1.id)
      |> MapSet.new()

    upcoming_ids =
      upcoming_characters(groups, cycle)
      |> Enum.map(& &1.id)
      |> MapSet.new()

    scheduled_ids =
      groups
      |> Enum.flat_map(fn group -> Enum.map(group, & &1.id) end)
      |> MapSet.new()

    Enum.reject(roster, fn character ->
      MapSet.member?(active_ids, character.id) or MapSet.member?(upcoming_ids, character.id) or
        not MapSet.member?(scheduled_ids, character.id)
    end)
  end

  defp build_schedule(groups, total_cycles, active_index, seconds_remaining, duration) do
    for index <- 0..(total_cycles - 1) do
      featured = Enum.at(groups, index, [])
      timing = schedule_timing(index, active_index, total_cycles, seconds_remaining, duration)

      %{
        cycle_index: index,
        cycle_label: "Banner #{index + 1}",
        category: featured_category_label(featured),
        character_ids: Enum.map(featured, & &1.id),
        character_names: Enum.map(featured, & &1.name),
        active: index == active_index,
        status: timing.status,
        starts_in_label: timing.starts_in_label
      }
    end
  end

  defp category_rotation_groups(roster) do
    roster
    |> Enum.group_by(& &1.category)
    |> Enum.sort_by(fn {category, _} -> category end)
    |> Enum.flat_map(fn {_category, characters} ->
      characters
      |> Enum.sort_by(& &1.id)
      |> chunk_characters(per_cycle())
    end)
  end

  defp chunk_characters(characters, size) when length(characters) <= size, do: [characters]

  defp chunk_characters(characters, size), do: Enum.chunk_every(characters, size)

  defp featured_category_label([]), do: nil

  defp featured_category_label([%{category: category} | _]), do: category

  defp featured_category_subheadline(nil), do: ""

  defp featured_category_subheadline(category) do
    " Featured category: " <> (category |> String.replace("_", " ") |> String.capitalize()) <> "."
  end

  defp schedule_timing(index, active_index, total_cycles, seconds_remaining, duration) do
    cond do
      index == active_index ->
        %{status: "live", starts_in_label: "Live now"}

      index == rem(active_index + 1, total_cycles) ->
        %{status: "next", starts_in_label: "Starts in #{format_duration(seconds_remaining)}"}

      true ->
        cycles_ahead = cycles_until(index, active_index, total_cycles)

        %{
          status: "scheduled",
          starts_in_label: "Starts in ~#{format_duration(seconds_remaining + cycles_ahead * duration)}"
        }
    end
  end

  defp cycles_until(index, active_index, total_cycles) do
    if index > active_index, do: index - active_index, else: total_cycles - active_index + index
  end

  defp cycle_state(groups, %DateTime{} = now) do
    duration = cycle_duration_seconds()
    total_cycles = max(length(groups), 1)
    epoch = cycle_epoch(now, duration)
    index = rem(div(epoch, duration), total_cycles)
    featured = Enum.at(groups, index, [])

    starts_at = DateTime.from_unix!(epoch, :second)
    ends_at = DateTime.add(starts_at, duration, :second)
    seconds_remaining = max(DateTime.diff(ends_at, now, :second), 0)

    %{
      index: index,
      total_cycles: total_cycles,
      featured: featured,
      starts_at: starts_at,
      ends_at: ends_at,
      seconds_remaining: seconds_remaining
    }
  end

  defp cycle_epoch(%DateTime{} = now, duration) when duration > 0 do
    div(DateTime.to_unix(now), duration) * duration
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
