defmodule AvatarBackend.MarketplaceTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Credits
  alias AvatarBackend.Gacha.{Catalog, Registry, Stock}
  alias AvatarBackend.Ledger
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.Store.InMemory

  setup do
    Stock.reset()
    Registry.reset()
    InMemory.reset()
    Marketplace.reset()
    Ledger.reset()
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

    assert {:ok, seller_collection} = Marketplace.list_collection(seller)
    assert seller_collection == []

    assert {:ok, buyer_collection} = Marketplace.list_collection(buyer)
    assert [%{"collectibleId" => ^collectible_id, "listingStatus" => "owned"}] = buyer_collection
  end

  test "escrows bid credits so settlement transfers ownership after other spending" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-escrow")
    buyer = "buyer-escrow"
    assert {:ok, %{credits_remaining: starting}} = Credits.get_user_credits(buyer, nil)

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 50,
               "durationSeconds" => 1
             })

    assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], 50)

    assert {:ok, %{credits_remaining: after_bid}} = Credits.get_user_credits(buyer, nil)
    assert after_bid == starting - 50

    assert {:ok, _} = Credits.spend_credits(buyer, nil, after_bid, "test", "escrow-spend-1", "test")

    Process.sleep(1100)

    assert {:ok, settled} = Marketplace.settle_auction(character.id, auction["id"])
    assert settled["status"] == "sold"

    assert %{owner_uid: ^buyer, status: :collected} =
             Registry.get_collectible(collectible_id)

    assert {:ok, %{credits_remaining: final}} = Credits.get_user_credits(buyer, nil)
    assert final == 0
  end

  test "collection marks listed avatars until they sell" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-listed")

    assert {:ok, [%{"listingStatus" => "owned"}]} = Marketplace.list_collection(seller)

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 40
             })

    assert {:ok, [listed]} = Marketplace.list_collection(seller)
    assert listed["listingStatus"] == "listed"
    assert listed["auctionId"] == auction["id"]
    assert listed["listingPath"] =~ character.id
    assert listed["listingStatusLabel"] == "For sale"
  end

  test "list_seller_sales returns completed seller auctions" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-sales")
    buyer = "buyer-sales"
    assert {:ok, _} = Credits.get_user_credits(buyer, nil)

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 45,
               "durationSeconds" => 1
             })

    assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], 45)
    Process.sleep(1100)
    assert {:ok, _} = Marketplace.settle_auction(character.id, auction["id"])

    assert {:ok, [sale]} = Marketplace.list_seller_sales(seller)
    assert sale["id"] == auction["id"]
    assert sale["status"] == "sold"
    assert sale["sellerUid"] == seller
  end

  test "list_collection includes generating pending instances" do
    {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    variation = hd(character.variations)
    uid = "seller-gen"

    {:ok, collectible_id} =
      Registry.claim_instance(character.id, variation.id, uid, %{
        display_name: "Pending pull",
        character_name: character.name,
        variation_name: variation.name,
        batch_id: "batch_pending_test"
      })

    assert {:ok, items} = Marketplace.list_collection(uid)
    item = Enum.find(items, &(&1["collectibleId"] == collectible_id))
    assert item["listingStatus"] == "generating"
    assert item["batchPath"] == "/batches/batch_pending_test"
    refute item["imageUrl"]
  end

  test "collection_summary counts owned vs listed" do
    {seller, collectible_id, _character} = seed_collected_avatar("seller-sum")

    assert {:ok, %{"total" => 1, "owned" => 1, "listed" => 0}} =
             Marketplace.collection_summary(seller)

    assert {:ok, _} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 40
             })

    assert {:ok, %{"total" => 1, "owned" => 0, "listed" => 1, "summaryLabel" => label}} =
             Marketplace.collection_summary(seller)

    assert label =~ "for sale"
  end

  test "list_buyer_purchases returns won auctions" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-purch")
    buyer = "buyer-purch"
    assert {:ok, _} = Credits.get_user_credits(buyer, nil)

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 35,
               "durationSeconds" => 1
             })

    assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], 35)
    Process.sleep(1100)
    assert {:ok, _} = Marketplace.settle_auction(character.id, auction["id"])

    assert {:ok, [purchase]} = Marketplace.list_buyer_purchases(buyer)
    assert purchase["id"] == auction["id"]
    assert purchase["status"] == "sold"
    assert purchase["buyerUid"] == buyer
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
    assert card["listingsLabel"] == "1 for sale"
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
