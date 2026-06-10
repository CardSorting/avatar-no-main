defmodule AvatarBackend.Gacha.Rotation do
  @moduledoc """
  Timed character collection banner cycles.

  Shows a small featured set of base characters at a time (default: 3); the
  lineup rotates on a fixed schedule so the forge banner stays focused.
  """
  alias AvatarBackend.Gacha.{Catalog, Stock}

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
        cycle = cycle_state(roster, now)

        {:ok,
         %{
           cycle_index: cycle.index,
           cycle_total: cycle.total_cycles,
           per_cycle: per_cycle(),
           starts_at: DateTime.to_iso8601(cycle.starts_at),
           ends_at: DateTime.to_iso8601(cycle.ends_at),
           seconds_remaining: cycle.seconds_remaining,
           time_remaining_label: format_duration(cycle.seconds_remaining),
           characters: cycle.featured,
           active_character_ids: Enum.map(cycle.featured, & &1.id)
         }}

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
        remaining: remaining,
        capacity: capacity,
        exhausted: remaining == 0
      }
    end)
  end

  defp cycle_state(roster, %DateTime{} = now) do
    per = per_cycle()
    duration = cycle_duration_seconds()
    total_cycles = max(div(length(roster) + per - 1, per), 1)
    epoch = cycle_epoch(now, duration)
    index = rem(div(epoch, duration), total_cycles)

    featured =
      roster
      |> Enum.drop(index * per)
      |> Enum.take(per)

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

  defp format_duration(seconds) when seconds < 60, do: "#{seconds}s"

  defp format_duration(seconds) when seconds < 3600 do
    minutes = div(seconds, 60)
    "#{minutes}m"
  end

  defp format_duration(seconds) when seconds < 86_400 do
    hours = div(seconds, 3600)
    minutes = div(rem(seconds, 3600), 60)
    if minutes > 0, do: "#{hours}h #{minutes}m", else: "#{hours}h"
  end

  defp format_duration(seconds) do
    days = div(seconds, 86_400)
    hours = div(rem(seconds, 86_400), 3600)
    if hours > 0, do: "#{days}d #{hours}h", else: "#{days}d"
  end
end
