defmodule AvatarBackendWeb.MarketplaceControllerTest do
  use AvatarBackendWeb.ConnCase, async: false

  import AvatarBackendWeb.AuthHelpers

  alias AvatarBackend.Credits
  alias AvatarBackend.Gacha.{Catalog, Registry, Stock}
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

  test "GET /api/marketplace/characters/:id/price-history returns snapshots", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("api-ph")
    buyer = "api-ph-buyer"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 42,
               "durationSeconds" => 1
             })

    assert {:ok, _} = Credits.get_user_credits(buyer, nil)
    assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], 42)
    Process.sleep(1100)
    assert {:ok, _} = Marketplace.settle_auction(character.id, auction["id"])

    body =
      conn
      |> get("/api/marketplace/characters/#{character.id}/price-history")
      |> json_response(200)

    assert body["characterId"] == character.id
    assert [%{"salePrice" => 42} | _] = body["history"]
  end

  test "POST bid returns 429 when rate limited", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("api-rl")
    buyer = "api-rl-buyer"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 5
             })

    assert {:ok, _} = Credits.get_user_credits(buyer, nil)

    for i <- 1..15 do
      assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], 5 + i - 1)
    end

    conn =
      conn
      |> auth_conn(buyer)
      |> put_req_header("content-type", "application/json")
      |> post(
        "/api/marketplace/characters/#{character.id}/auctions/#{auction["id"]}/bids",
        Jason.encode!(%{"amount" => 20})
      )

    assert conn.status == 429
    assert %{"error" => error} = Jason.decode!(conn.resp_body)
    assert error =~ "Too many bids"
  end

  defp seed_collected_avatar(uid) do
    {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    variation = hd(character.variations)
    batch_id = "batch_#{uid}"

    {:ok, collectible_id} =
      Registry.claim_instance(character.id, variation.id, uid, %{
        display_name: "#{character.name} — #{variation.name}",
        character_name: character.name,
        variation_name: variation.name
      })

    :ok = Registry.attach_batch(collectible_id, batch_id)
    :ok = Registry.finalize(batch_id, "https://cdn.example.com/#{collectible_id}.png")

    {uid, collectible_id, character}
  end
end
