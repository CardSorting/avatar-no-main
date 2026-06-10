defmodule AvatarBackend.Marketplace.SavedListingsTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Gacha.{Catalog, Registry, Stock}
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.{SavedListings, Store.InMemory}

  setup do
    Stock.reset()
    Registry.reset()
    InMemory.reset()
    Marketplace.reset()
    :ok
  end

  test "toggle saves and unsaves a listing" do
    {seller, collectible_id, character} = seed_collected_avatar("save-seller")
    watcher = "save-watcher"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{"collectibleId" => collectible_id, "startPrice" => 40})

    refute Marketplace.saved_listing?(watcher, character.id, auction["id"])
    assert {:ok, true} = Marketplace.toggle_saved_listing(watcher, character.id, auction["id"])
    assert Marketplace.saved_listing?(watcher, character.id, auction["id"])
    assert {:ok, false} = Marketplace.toggle_saved_listing(watcher, character.id, auction["id"])
    refute Marketplace.saved_listing?(watcher, character.id, auction["id"])
  end

  test "list_saved_auctions returns active bookmarked listings" do
    {seller, collectible_id, character} = seed_collected_avatar("save-list")
    watcher = "save-list-user"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{"collectibleId" => collectible_id, "startPrice" => 55})

    assert {:ok, true} = Marketplace.toggle_saved_listing(watcher, character.id, auction["id"])
    assert {:ok, [listing]} = Marketplace.list_saved_auctions(watcher)
    assert listing["id"] == auction["id"]
    assert listing["status"] == "active"
  end

  test "list_saved_auctions omits sold listings" do
    {seller, collectible_id, character} = seed_collected_avatar("save-ended")
    buyer = "save-ended-buyer"
    watcher = "save-ended-user"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 30,
               "durationSeconds" => 1
             })

    assert {:ok, true} = Marketplace.toggle_saved_listing(watcher, character.id, auction["id"])
    assert {:ok, _} = AvatarBackend.Credits.get_user_credits(buyer, nil)
    assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], 30)
    Process.sleep(1100)
    assert {:ok, settled} = Marketplace.settle_auction(character.id, auction["id"])
    assert settled["status"] == "sold"
    assert {:ok, []} = Marketplace.list_saved_auctions(watcher)
    assert SavedListings.saved?(watcher, character.id, auction["id"])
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
