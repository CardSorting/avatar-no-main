defmodule AvatarBackendWeb.GachaControllerTest do
  use AvatarBackendWeb.ConnCase, async: false

  alias AvatarBackend.Gacha.Stock

  setup do
    Stock.reset()
    :ok
  end

  test "GET /api/gacha/rotation returns camelCase banner payload", %{conn: conn} do
    body =
      conn
      |> get("/api/gacha/rotation")
      |> json_response(200)

    assert %{"headline" => _, "characters" => characters, "pullSummary" => pull_summary} = body
    assert is_list(characters)
    assert hd(characters)["statusLabel"]
    assert pull_summary["oddsLabel"]
  end

  test "GET /gacha/characters/:id/portrait returns image for all roster characters", %{conn: conn} do
    for character_id <- [
          "cipher_nine",
          "relay_wisp",
          "signal_ghost",
          "crimson_blade",
          "ash_morrow",
          "ember_veil",
          "neon_runner",
          "null_tide",
          "holo_anchor"
        ] do
      conn = get(conn, "/gacha/characters/#{character_id}/portrait")
      assert conn.status == 200
      assert byte_size(conn.resp_body) > 0
    end
  end
end
