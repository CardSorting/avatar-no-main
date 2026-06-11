defmodule AvatarBackend.Marketplace.Broadcasts do
  @moduledoc """
  PubSub topics for live marketplace bid and settlement updates.
  """
  alias AvatarBackend.Events

  def auction_topic(auction_id) when is_binary(auction_id), do: "marketplace:auction:" <> auction_id

  def user_topic(uid) when is_binary(uid), do: "marketplace:user:" <> uid

  @doc "Broadcasts after a successful bid. Notifies previous high bidder when displaced."
  def bid_placed(auction_map, opts \\ []) when is_map(auction_map) do
    previous_uid = Keyword.get(opts, :previous_bidder_uid)
    previous_bid = Keyword.get(opts, :previous_bid, 0)

    Events.broadcast(auction_topic(auction_map["id"]), "bid_placed", %{
      "auction" => auction_map,
      "previousHighestBidderUid" => previous_uid,
      "previousBid" => previous_bid
    })

    if is_binary(previous_uid) and previous_uid != "" and previous_uid != auction_map["highestBidderUid"] do
      Events.broadcast(user_topic(previous_uid), "outbid", %{
        "auctionId" => auction_map["id"],
        "characterId" => auction_map["characterId"],
        "refundAmount" => previous_bid
      })
    end

    if previous_bid == 0 and auction_map["bidCount"] == 1 do
      Events.broadcast(user_topic(auction_map["sellerUid"]), "listing_first_bid", %{
        "auction" => auction_map
      })
    end

    :ok
  end

  @doc "Broadcasts when an auction settles (sold or expired)."
  def settled(auction_map) when is_map(auction_map) do
    Events.broadcast(auction_topic(auction_map["id"]), "settled", %{"auction" => auction_map})

    if auction_map["status"] == "sold" do
      inventory_payload = %{
        "auctionId" => auction_map["id"],
        "characterId" => auction_map["characterId"],
        "collectibleId" => auction_map["collectibleId"],
        "salePrice" => auction_map["currentBid"],
        "title" => auction_map["title"]
      }

      Events.broadcast(user_topic(auction_map["buyerUid"]), "collectible_acquired", inventory_payload)
      Events.broadcast(user_topic(auction_map["sellerUid"]), "collectible_sold", inventory_payload)
    end

    :ok
  end

  @doc "Broadcasts when a seller cancels before any bids."
  def cancelled(auction_map) when is_map(auction_map) do
    Events.broadcast(auction_topic(auction_map["id"]), "cancelled", %{"auction" => auction_map})

    Events.broadcast(user_topic(auction_map["sellerUid"]), "listing_cancelled", %{
      "auction" => auction_map,
      "collectibleId" => auction_map["collectibleId"]
    })

    :ok
  end
end
