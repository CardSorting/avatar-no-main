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

  test "GET /gacha/characters/:id/portrait returns image or 404", %{conn: conn} do
    conn = get(conn, "/gacha/characters/cipher_nine/portrait")

    assert conn.status in [200, 404]
  end
end
