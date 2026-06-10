defmodule AvatarBackendWeb.MarketplaceControllerTest do
  use AvatarBackendWeb.ConnCase, async: false

  alias AvatarBackend.Gacha.{Registry, Stock}
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.Store.InMemory

  setup do
    Stock.reset()
    Registry.reset()
    InMemory.reset()
    Marketplace.reset()
    :ok
  end

  test "GET /api/marketplace/openapi returns OpenAPI 3.1 document", %{conn: conn} do
    body =
      conn
      |> get("/api/marketplace/openapi")
      |> json_response(200)

    assert body["openapi"] == "3.1.0"
    assert body["info"]["title"] == "Galx Marketplace API"
    assert get_in(body, ["paths", "/marketplace/characters/{characterId}/auctions/{auctionId}/bids", "post"])
  end

  test "GET /api/marketplace returns overview", %{conn: conn} do
    body =
      conn
      |> get("/api/marketplace")
      |> json_response(200)

    assert body["activeListings"] == 0
    assert body["endingSoonCount"] == 0
    assert is_list(body["recentSales"])
  end
end
