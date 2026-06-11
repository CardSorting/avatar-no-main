defmodule AvatarBackend.Gacha.Presenter do
  @moduledoc """
  Client-friendly labels and JSON shapes for gacha rotation data.
  """
  def rotation_banner(banner) when is_map(banner) do
    %{
      "headline" => banner.headline,
      "subheadline" => banner.subheadline,
      "featuredCategory" => Map.get(banner, :featured_category),
      "featuredCategoryLabel" => category_label(Map.get(banner, :featured_category)),
      "spotlightCharacterId" => Map.get(banner, :spotlight_character_id),
      "spotlightCharacterName" => Map.get(banner, :spotlight_character_name),
      "cycleIndex" => banner.cycle_index,
      "cycleTotal" => banner.cycle_total,
      "cycleLabel" => banner.cycle_label,
      "perCycle" => banner.per_cycle,
      "rosterSize" => banner.roster_size,
      "startsAt" => banner.starts_at,
      "endsAt" => banner.ends_at,
      "secondsRemaining" => banner.seconds_remaining,
      "timeRemaining" => time_remaining(banner.time_remaining),
      "timeRemainingLabel" => banner.time_remaining_label,
      "activeCharacterIds" => banner.active_character_ids,
      "characters" => Enum.map(banner.characters, &character/1),
      "upcoming" => Enum.map(banner.upcoming, &character/1),
      "waiting" => Enum.map(banner.waiting, &character/1),
      "schedule" => Enum.map(banner.schedule, &schedule_entry/1),
      "pullSummary" => pull_summary(banner.pull_summary),
      "poolSummary" => pool_summary(banner),
      "rateTable" => rate_table(Map.get(banner.pull_summary, :rate_table))
    }
  end

  defp character(character) do
    %{
      "id" => character.id,
      "name" => character.name,
      "category" => character.category,
      "categoryLabel" => category_label(character.category),
      "imageUrl" => character.image_url,
      "remaining" => character.remaining,
      "capacity" => character.capacity,
      "exhausted" => character.exhausted,
      "stockLabel" => character.stock_label,
      "status" => character.status,
      "statusLabel" => character.status_label,
      "stockPercent" => stock_percent(character)
    }
  end

  defp schedule_entry(entry) do
    %{
      "cycleIndex" => entry.cycle_index,
      "cycleLabel" => entry.cycle_label,
      "category" => Map.get(entry, :category),
      "categoryLabel" => category_label(Map.get(entry, :category)),
      "characterIds" => entry.character_ids,
      "characterNames" => entry.character_names,
      "active" => entry.active,
      "status" => entry.status,
      "statusLabel" => entry.starts_in_label,
      "startsInLabel" => entry.starts_in_label
    }
  end

  def recent_pulls(pulls) when is_list(pulls) do
    Enum.map(pulls, fn pull ->
      %{
        "id" => pull.id,
        "characterId" => pull.character_id,
        "variationId" => pull.variation_id,
        "displayName" => pull.display_name,
        "characterName" => pull.character_name,
        "variationName" => pull.variation_name,
        "imageUrl" => pull.image_url,
        "collectedAt" => pull.collected_at,
        "timeAgoLabel" => pull.time_ago_label,
        "featuredPull" => pull.featured_pull
      }
    end)
  end

  def live_stats(stats) when is_map(stats) do
    %{
      "cardsRemaining" => stats.cards_remaining,
      "totalCards" => stats.total_cards,
      "characters" => stats.characters,
      "featuredLive" => stats.featured_live,
      "pullsToday" => stats.pulls_today
    }
  end

  def watchlist_entries(entries) when is_list(entries) do
    Enum.map(entries, fn entry ->
      %{
        "id" => entry.id,
        "name" => entry.name,
        "category" => entry.category,
        "categoryLabel" => category_label(entry.category),
        "imageUrl" => entry.image_url,
        "rotationStatus" => entry.rotation_status,
        "rotationLabel" => entry.rotation_label,
        "featuredNow" => entry.featured_now,
        "upcoming" => entry.upcoming
      }
    end)
  end

  defp pull_summary(summary) do
    %{
      "liveCollections" => summary.live_collections,
      "featuredCollections" => summary.featured_collections,
      "canPull" => summary.can_pull,
      "statusLabel" => summary.status_label,
      "oddsLabel" => Map.get(summary, :odds_label),
      "offRotationSlots" => Map.get(summary, :off_rotation_slots, 0),
      "rateTable" => Map.get(summary, :rate_table),
      "effectiveRates" => Map.get(summary, :effective_rates)
    }
  end

  def welfare_summary(%{pity: pity, spark: spark, sr_floor: sr_floor}) do
    %{
      "pity" => pity_summary(pity),
      "spark" => spark_summary(spark),
      "srFloor" => sr_floor_summary(sr_floor)
    }
  end

  def sr_floor_summary(summary) when is_map(summary) do
    %{
      "points" => summary.points,
      "threshold" => summary.threshold,
      "pullsToFloor" => summary.pulls_to_floor,
      "guaranteeReady" => summary.guarantee_ready,
      "guaranteeTier" => summary.guarantee_tier,
      "totalFloorTriggers" => summary.total_floor_triggers
    }
  end

  def spark_summary(summary) when is_map(summary) do
    %{
      "points" => summary.points,
      "threshold" => summary.threshold,
      "pullsToSpark" => summary.pulls_to_spark,
      "guaranteeReady" => summary.guarantee_ready,
      "guaranteeTier" => summary.guarantee_tier,
      "totalSparkTriggers" => summary.total_spark_triggers
    }
  end

  def pity_summary(summary) when is_map(summary) do
    %{
      "pullsSinceSsr" => summary.pulls_since_ssr,
      "pullsSinceUr" => summary.pulls_since_ur,
      "totalPulls" => summary.total_pulls,
      "hardSsrAt" => summary.hard_ssr_at,
      "hardUrAt" => summary.hard_ur_at,
      "softSsrStartsAt" => summary.soft_ssr_starts_at,
      "softUrStartsAt" => summary.soft_ur_starts_at,
      "nextHardPity" => summary.next_hard_pity,
      "ssrProgressPercent" => summary.ssr_progress_percent,
      "urProgressPercent" => summary.ur_progress_percent,
      "forcedTier" => summary.forced_tier
    }
  end

  defp rate_table(nil), do: nil

  defp rate_table(table) when is_map(table) do
    %{
      "ur" => Map.get(table, "ur"),
      "ssr" => Map.get(table, "ssr"),
      "sr" => Map.get(table, "sr"),
      "r" => Map.get(table, "r"),
      "label" => Map.get(table, :label) || Map.get(table, "label")
    }
  end

  defp pool_summary(banner) do
    %{
      "featuredSlots" => banner.pool_summary.featured_slots,
      "featuredSlotsLabel" => banner.pool_summary.featured_slots_label,
      "offRotationSlots" => Map.get(banner.pool_summary, :off_rotation_slots, 0),
      "offRotationSlotsLabel" => Map.get(banner.pool_summary, :off_rotation_slots_label)
    }
  end

  defp time_remaining(parts) when is_map(parts) do
    %{
      "days" => parts.days,
      "hours" => parts.hours,
      "minutes" => parts.minutes,
      "seconds" => parts.seconds,
      "label" => parts.label,
      "compactLabel" => parts.compact_label
    }
  end

  defp stock_percent(%{capacity: 0}), do: 0.0

  defp stock_percent(%{capacity: capacity, remaining: remaining}) do
    Float.round(remaining / capacity * 100, 1)
  end

  defp category_label(category) when is_binary(category) do
    category |> String.replace("_", " ") |> String.capitalize()
  end
end
