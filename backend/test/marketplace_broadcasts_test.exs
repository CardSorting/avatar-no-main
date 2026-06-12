defmodule AvatarBackend.Marketplace.BroadcastsTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Credits
  alias AvatarBackend.Events
  alias AvatarBackend.Gacha.{Catalog, Registry, Stock}
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.{Broadcasts, Store.InMemory}

  setup do
    Stock.reset()
    Registry.reset()
    InMemory.reset()
    Marketplace.reset()
    :ok
  end

  test "listing_created broadcasts on character and browse topics" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-created")

    Events.subscribe(Broadcasts.character_topic(character.id))
    Events.subscribe(Broadcasts.browse_topic())

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{"collectibleId" => collectible_id, "startPrice" => 50})

    assert_receive %Phoenix.Socket.Broadcast{
      topic: topic,
      event: "listing_created",
      payload: %{"auction" => ^auction}
    }

    assert topic == Broadcasts.character_topic(character.id)

    assert_receive %Phoenix.Socket.Broadcast{
      topic: browse_topic,
      event: "listing_created",
      payload: %{"auction" => ^auction}
    }

    assert browse_topic == Broadcasts.browse_topic()
  end

  test "bid_placed broadcasts on auction topic" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-bcast")
    buyer = "buyer-bcast"
    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{"collectibleId" => collectible_id, "startPrice" => 40})

    Events.subscribe(Broadcasts.auction_topic(auction["id"]))
    Events.subscribe(Broadcasts.character_topic(character.id))
    Events.subscribe(Broadcasts.ending_soon_topic())

    assert {:ok, _} = Credits.get_user_credits(buyer, nil)
    assert {:ok, updated} = Marketplace.place_bid(buyer, character.id, auction["id"], 40)

    assert_receive %Phoenix.Socket.Broadcast{
      topic: topic,
      event: "bid_placed",
      payload: %{"auction" => ^updated}
    }

    assert topic == Broadcasts.auction_topic(auction["id"])

    assert_receive %Phoenix.Socket.Broadcast{
      topic: char_topic,
      event: "bid_placed",
      payload: %{"auction" => ^updated}
    }

    assert char_topic == Broadcasts.character_topic(character.id)

    if updated["endingSoon"] do
      ending_topic = Broadcasts.ending_soon_topic()

      assert_receive %Phoenix.Socket.Broadcast{
        topic: ^ending_topic,
        event: "bid_placed",
        payload: %{"auction" => ^updated}
      }
    end
  end

  test "outbid notifies previous high bidder on user topic" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-outbid")
    buyer_a = "buyer-a"
    buyer_b = "buyer-b"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{"collectibleId" => collectible_id, "startPrice" => 30})

    assert {:ok, _} = Credits.get_user_credits(buyer_a, nil)
    assert {:ok, _} = Credits.get_user_credits(buyer_b, nil)
    assert {:ok, _} = Marketplace.place_bid(buyer_a, character.id, auction["id"], 30)

    Events.subscribe(Broadcasts.user_topic(buyer_a))

    assert {:ok, _} = Marketplace.place_bid(buyer_b, character.id, auction["id"], 31)

    assert_receive %Phoenix.Socket.Broadcast{
      event: "outbid",
      payload: %{"auctionId" => id, "characterId" => char_id, "refundAmount" => 30}
    }

    assert id == auction["id"]
    assert char_id == character.id
  end

  test "settled broadcasts on auction topic" do
    {seller, collectible_id, character} = seed_collected_avatar("seller-settle")
    buyer = "buyer-settle"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 20,
               "durationSeconds" => 1
             })

    assert {:ok, _} = Credits.get_user_credits(buyer, nil)
    assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], 20)
    Process.sleep(1100)

    Events.subscribe(Broadcasts.auction_topic(auction["id"]))
    Events.subscribe(Broadcasts.character_topic(character.id))
    Events.subscribe(Broadcasts.ending_soon_topic())

    assert {:ok, settled} = Marketplace.settle_auction(character.id, auction["id"])
    assert settled["status"] == "sold"

    assert_receive %Phoenix.Socket.Broadcast{event: "settled", payload: %{"auction" => ^settled}}

    assert_receive %Phoenix.Socket.Broadcast{
      topic: char_topic,
      event: "settled",
      payload: %{"auction" => ^settled}
    }

    assert char_topic == Broadcasts.character_topic(character.id)

    ending_topic = Broadcasts.ending_soon_topic()

    assert_receive %Phoenix.Socket.Broadcast{
      topic: ^ending_topic,
      event: "settled",
      payload: %{"auction" => ^settled}
    }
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
