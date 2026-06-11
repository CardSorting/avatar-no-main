defmodule AvatarBackend.GachaWatchlistTest do
  use ExUnit.Case, async: false
  use AvatarBackendWeb.ConnCase

  alias AvatarBackend.Gacha
  alias AvatarBackend.Gacha.{Rotation, Stock, Watchlist}

  setup do
    Stock.reset()
    Watchlist.reset()
    :ok
  end

  test "toggle adds and removes watched characters" do
    assert {:ok, true} = Watchlist.toggle("user-a", "cipher_nine")
    assert Watchlist.watched?("user-a", "cipher_nine")
    assert {:ok, false} = Watchlist.toggle("user-a", "cipher_nine")
    refute Watchlist.watched?("user-a", "cipher_nine")
  end

  test "entries_for annotates rotation status" do
    Watchlist.toggle("user-a", "cipher_nine")
    entries = Watchlist.entries_for("user-a")
    assert length(entries) == 1
    assert hd(entries).rotation_label
    assert is_boolean(hd(entries).featured_now)
  end

  test "featured_alerts returns watched characters with stock" do
    assert {:ok, banner} = Rotation.current_banner()
    available_id = hd(banner.active_character_ids)

    Watchlist.toggle("user-a", available_id)
    alerts = Watchlist.featured_alerts("user-a", banner)

    assert length(alerts) == 1
    assert hd(alerts).character_id == available_id
  end

  test "banner has no rotation schedule" do
    assert {:ok, banner} = Gacha.rotation_banner()
    assert banner.schedule == []
  end

  test "GET /api/gacha/watchlist requires auth", %{conn: conn} do
    conn = get(conn, "/api/gacha/watchlist")
    assert conn.status in [401, 403]
  end

  test "authenticated watchlist API toggle and list", %{conn: conn} do
    conn = AvatarBackendWeb.AuthHelpers.auth_conn(conn, "watch-user")

    assert %{"watched" => true} =
             conn
             |> post("/api/gacha/watchlist/cipher_nine/toggle")
             |> json_response(200)

    assert %{"entries" => entries, "featuredCount" => _} =
             build_conn()
             |> AvatarBackendWeb.AuthHelpers.auth_conn("watch-user")
             |> get("/api/gacha/watchlist")
             |> json_response(200)

    assert Enum.any?(entries, &(&1["id"] == "cipher_nine"))
  end
end
