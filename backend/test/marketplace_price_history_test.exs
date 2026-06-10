defmodule AvatarBackend.Marketplace.PriceHistoryTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Credits
  alias AvatarBackend.Gacha.{Catalog, Registry, Stock}
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.{PriceHistory, Store.InMemory}
  alias AvatarBackend.RateLimiter

  setup do
    Stock.reset()
    Registry.reset()
    InMemory.reset()
    Marketplace.reset()
    RateLimiter.reset()
    :ok
  end

  test "settled sale appends price history snapshot" do
    {seller, collectible_id, character} = seed_collected_avatar("ph-seller")
    buyer = "ph-buyer"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 55,
               "durationSeconds" => 1
             })

    assert {:ok, _} = Credits.get_user_credits(buyer, nil)
    assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], 55)
    Process.sleep(1100)

    assert {:ok, settled} = Marketplace.settle_auction(character.id, auction["id"])
    assert settled["status"] == "sold"

    assert {:ok, [row]} = Marketplace.character_price_history(character.id, 5)
    assert row["auctionId"] == auction["id"]
    assert row["salePrice"] == 55
    assert row["salePriceLabel"] =~ "55"
  end

  test "bid rate limit returns error after threshold" do
    {seller, collectible_id, character} = seed_collected_avatar("rl-seller")
    buyer = "rl-buyer"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 10
             })

    assert {:ok, _} = Credits.get_user_credits(buyer, nil)

    for i <- 1..15 do
      assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], 10 + i - 1)
    end

    assert {:error, :rate_limited} =
             Marketplace.place_bid(buyer, character.id, auction["id"], 25)
  end

  test "price history reset clears persisted entries" do
    PriceHistory.record_sale(%{
      character_id: "cipher_nine",
      auction_id: "auc_test",
      sale_price: 40,
      floor_price: 30,
      title: "Test",
      sold_at: DateTime.utc_now()
    })

    assert {:ok, [_]} = Marketplace.character_price_history("cipher_nine", 5)
    :ok = PriceHistory.reset()
    assert {:ok, []} = Marketplace.character_price_history("cipher_nine", 5)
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
