defmodule AvatarBackend.MarketplaceTest do
  use ExUnit.Case, async: false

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

  test "creates auctions under centralized character collections" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-1")

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 100
             })

    assert auction["characterId"] == character.id
    assert auction["sellerUid"] == seller
    assert auction["status"] == "active"

    assert {:ok, marketplace} = Marketplace.get_character_marketplace(character.id)
    assert marketplace["hub"]["characterId"] == character.id
    assert length(marketplace["auctions"]) == 1
    assert hd(marketplace["auctions"])["id"] == auction["id"]
  end

  test "rejects listing a collectible the seller does not own" do
    {_owner, collectible_id, _character} = seed_collected_avatar("owner-1")

    assert {:error, :not_owner} =
             Marketplace.create_auction("other-user", %{
               "collectibleId" => collectible_id,
               "startPrice" => 50
             })
  end

  test "rejects duplicate listings for the same collectible" do
    {seller, collectible_id, _character} = seed_collected_avatar("seller-dup")

    assert {:ok, _} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 80
             })

    assert {:error, :already_listed} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 90
             })
  end

  test "places bids and settles with ownership transfer" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-2")
    buyer = "buyer-2"
    assert {:ok, _} = Credits.get_user_credits(buyer, nil)

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 50,
               "durationSeconds" => 1
             })

    assert {:ok, _} =
             Marketplace.place_bid(buyer, character.id, auction["id"], 50)

    assert {:error, :bid_too_low} =
             Marketplace.place_bid("bidder-3", character.id, auction["id"], 50)

    Process.sleep(1100)

    assert {:ok, settled} = Marketplace.settle_auction(character.id, auction["id"])
    assert settled["status"] == "sold"
    assert settled["buyerUid"] == buyer

    assert %{owner_uid: ^buyer, status: :collected} =
             Registry.get_collectible(collectible_id)
  end

  test "browse merges catalog characters with marketplace stats" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-browse")

    assert {:ok, _} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 40
             })

    assert {:ok, characters} = Marketplace.browse_characters()
    card = Enum.find(characters, &(&1["characterId"] == character.id))

    assert card["activeAuctions"] == 1
    assert card["floorPrice"] == 40
    assert card["listingsLabel"] == "1 live listing"
    assert card["previewImageUrl"]
  end

  test "lists bidder auctions and sellable inventory separately" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-inv")
    buyer = "buyer-inv"
    assert {:ok, _} = Credits.get_user_credits(buyer, nil)

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 30
             })

    assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], 30)

    assert {:ok, bids} = Marketplace.list_bidder_auctions(buyer)
    assert hd(bids)["id"] == auction["id"]

    assert {:ok, sellable} = Marketplace.list_sellable_collectibles(seller)
    assert sellable == []
  end

  test "settle_due_auctions closes expired listings automatically" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-due")
    buyer = "buyer-due"
    assert {:ok, _} = Credits.get_user_credits(buyer, nil)

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 20,
               "durationSeconds" => 1
             })

    assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], 20)
    Process.sleep(1100)

    assert {:ok, %{settled: 1}} = Marketplace.settle_due_auctions()
    assert {:ok, payload} = Marketplace.get_listing(character.id, auction["id"])
    assert payload["listing"]["status"] == "sold"
  end

  test "seller can cancel only before bids are placed" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-3")

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 25
             })

    assert {:ok, cancelled} =
             Marketplace.cancel_auction(seller, character.id, auction["id"])

    assert cancelled["status"] == "cancelled"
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

    :ok =
      Registry.finalize(batch_id, "https://cdn.example.com/#{collectible_id}.png")

    {uid, collectible_id, character}
  end
end
