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

  test "GET /api/marketplace/collection returns owned inventory", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("api-collection")

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 25
             })

    body =
      conn
      |> auth_conn(seller)
      |> get("/api/marketplace/collection")
      |> json_response(200)

    assert [%{"listingStatus" => "listed", "auctionId" => id}] = body["items"]
    assert id == auction["id"]
    assert body["summary"]["listed"] == 1

    assert {:ok, _} = Marketplace.cancel_auction(seller, character.id, auction["id"])

    cleared =
      conn
      |> auth_conn(seller)
      |> get("/api/marketplace/collection")
      |> json_response(200)

    assert [%{"listingStatus" => "owned"}] = cleared["items"]
  end

  test "GET /api/marketplace/my-purchases returns won auctions", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("api-purch")
    buyer = "api-purch-buyer"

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
      |> auth_conn(buyer)
      |> get("/api/marketplace/my-purchases")
      |> json_response(200)

    id = auction["id"]
    assert [%{"id" => ^id, "status" => "sold"}] = body["purchases"]
  end

  test "GET /api/marketplace/my-sales returns seller sales history", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("api-sales")
    buyer = "api-sales-buyer"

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
      |> auth_conn(seller)
      |> get("/api/marketplace/my-sales")
      |> json_response(200)

    id = auction["id"]
    assert [%{"id" => ^id, "status" => "sold"}] = body["sales"]
  end

  test "GET /api/marketplace/openapi returns OpenAPI 3.1 document", %{conn: conn} do
    body =
      conn
      |> get("/api/marketplace/openapi")
      |> json_response(200)

    assert body["openapi"] == "3.1.0"
    assert body["info"]["title"] == "Galx Marketplace API"
    assert get_in(body, ["paths", "/marketplace/characters/{characterId}/auctions/{auctionId}/bids", "post"])
    assert get_in(body, ["paths", "/marketplace/characters/{characterId}/price-history", "get"])
    assert get_in(body, ["paths", "/marketplace/collection", "get"])
    assert get_in(body, ["paths", "/marketplace/my-purchases", "get"])
    assert get_in(body, ["paths", "/marketplace/my-sales", "get"])
    assert get_in(body, ["paths", "/marketplace/my-saved", "get"])
    assert get_in(body, ["paths", "/marketplace/characters/{characterId}/auctions/{auctionId}/saved", "post"])
  end

  test "GET /api/marketplace/my-saved and POST saved toggle", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("api-saved")
    watcher = "api-saved-watcher"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 25
             })

    empty =
      conn
      |> auth_conn(watcher)
      |> get("/api/marketplace/my-saved")
      |> json_response(200)

    assert empty["listings"] == []

    saved =
      conn
      |> auth_conn(watcher)
      |> post(
        "/api/marketplace/characters/#{character.id}/auctions/#{auction["id"]}/saved"
      )
      |> json_response(200)

    assert saved["saved"] == true

    listed =
      conn
      |> auth_conn(watcher)
      |> get("/api/marketplace/my-saved")
      |> json_response(200)

    id = auction["id"]
    assert [%{"id" => ^id}] = listed["listings"]

    removed =
      conn
      |> auth_conn(watcher)
      |> post(
        "/api/marketplace/characters/#{character.id}/auctions/#{auction["id"]}/saved"
      )
      |> json_response(200)

    assert removed["saved"] == false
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
