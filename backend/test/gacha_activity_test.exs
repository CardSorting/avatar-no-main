defmodule AvatarBackend.GachaActivityTest do
  use ExUnit.Case, async: false
  use AvatarBackendWeb.ConnCase

  alias AvatarBackend.Gacha
  alias AvatarBackend.Events
  alias AvatarBackend.Gacha.{Activity, Broadcasts, Registry, Stock, Watchlist}

  setup do
    Stock.reset()
    Registry.reset()
    Watchlist.reset()
    :ok
  end

  test "recent_pulls returns newest collected entries first" do
    meta = %{
      display_name: "Test",
      character_name: "Cipher Nine",
      variation_name: "Var"
    }

    {:ok, inst1} = Registry.claim_instance("cipher_nine", "neon_arcade_runner", "user-a", meta)
    :ok = Registry.attach_batch(inst1, "batch_a")
    :ok = Registry.finalize("batch_a", "https://example.com/a.png")

    Process.sleep(5)

    {:ok, inst2} = Registry.claim_instance("cipher_nine", "crimson_samurai", "user-b", meta)
    :ok = Registry.attach_batch(inst2, "batch_b")
    :ok = Registry.finalize("batch_b", "https://example.com/b.png")

    [first | _] = Activity.recent_pulls(2)
    assert first.variation_id == "crimson_samurai"
    assert first.time_ago_label
  end

  test "live_stats exposes forge counters" do
    stats = Activity.live_stats()
    assert is_integer(stats.cards_remaining)
    assert is_integer(stats.featured_live)
    assert is_integer(stats.pulls_today)
  end

  test "watchlist notifications are unused without banner rotation" do
    assert {:ok, banner} = Gacha.rotation_banner()
    available_id = hd(banner.active_character_ids)

    Watchlist.toggle("notify-user", available_id)

    assert Watchlist.pending_notifications("notify-user", banner) == []
    :ok = Watchlist.acknowledge_banner("notify-user", banner.cycle_index)
    assert Watchlist.pending_notifications("notify-user", banner) == []
  end

  test "pull_collected broadcasts on activity topic" do
    Events.subscribe(Broadcasts.activity_topic())

    meta = %{
      display_name: "Broadcast Pull",
      character_name: "Cipher Nine",
      variation_name: "Neon"
    }

    {:ok, inst} = Registry.claim_instance("cipher_nine", "neon_arcade_runner", "user-broadcast", meta)
    :ok = Registry.attach_batch(inst, "batch_broadcast")
    :ok = Registry.finalize("batch_broadcast", "https://example.com/broadcast.png")

    assert %{} = entry = Registry.get_by_batch("batch_broadcast")
    Broadcasts.pull_collected(entry)

    assert_receive %Phoenix.Socket.Broadcast{
      event: "pull_collected",
      payload: %{pull: %{id: ^inst, owner_uid: "user-broadcast"}}
    }
  end

  test "registry exposes collected entry by batch id for collector broadcasts" do
    {:ok, inst} = Registry.claim_instance("cipher_nine", "neon_arcade_runner", "user-c", %{
      display_name: "X",
      character_name: "Cipher Nine",
      variation_name: "Neon"
    })

    :ok = Registry.attach_batch(inst, "batch_c")
    :ok = Registry.finalize("batch_c", "https://example.com/c.png")

    assert %{status: :collected, collectible_id: ^inst} = Registry.get_by_batch("batch_c")
  end

  test "GET /api/gacha/recent-pulls returns feed payload", %{conn: conn} do
    assert %{"pulls" => pulls, "stats" => stats} =
             conn
             |> get("/api/gacha/recent-pulls")
             |> json_response(200)

    assert is_list(pulls)
    assert stats["cardsRemaining"] != nil
  end
end
