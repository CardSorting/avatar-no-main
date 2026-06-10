defmodule AvatarBackend.Gacha.Broadcasts do
  @moduledoc """
  PubSub topics for live gacha rotation and community pull feeds.
  """
  alias AvatarBackend.Events
  alias AvatarBackend.Gacha.{Activity, Presenter}

  def activity_topic, do: "gacha:activity"
  def rotation_topic, do: "gacha:rotation"

  @doc "Broadcasts a newly collected pull to discovery surfaces."
  def pull_collected(entry) when is_map(entry) do
    pull = Activity.enrich_entry(entry)

    Events.broadcast(activity_topic(), "pull_collected", %{
      pull: pull,
      stats: Activity.live_stats()
    })
  end

  @doc "Broadcasts countdown sync for active banner timers."
  def rotation_tick(banner) when is_map(banner) do
    Events.broadcast(rotation_topic(), "rotation_tick", %{
      cycle_index: banner.cycle_index,
      seconds_remaining: banner.seconds_remaining,
      time_remaining: banner.time_remaining
    })
  end

  @doc "Broadcasts when the featured banner lineup changes."
  def rotation_changed(banner) when is_map(banner) do
    Events.broadcast(rotation_topic(), "rotation_changed", %{
      banner: banner,
      banner_json: Presenter.rotation_banner(banner)
    })
  end
end
