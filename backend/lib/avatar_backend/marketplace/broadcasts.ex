defmodule AvatarBackend.Marketplace.Broadcasts do
  @moduledoc """
  PubSub topics for live marketplace bid and settlement updates.
  """
  alias AvatarBackend.Events
  alias AvatarBackend.Marketplace.Presenter

  def auction_topic(auction_id) when is_binary(auction_id), do: "marketplace:auction:" <> auction_id

  def character_topic(character_id) when is_binary(character_id),
    do: "marketplace:character:" <> character_id

  def ending_soon_topic, do: "marketplace:ending_soon"

  def browse_topic, do: "marketplace:browse"

  def user_topic(uid) when is_binary(uid), do: "marketplace:user:" <> uid

  @doc "Broadcasts after a successful bid. Notifies previous high bidder when displaced."
  def bid_placed(auction_map, opts \\ []) when is_map(auction_map) do
    previous_uid = Keyword.get(opts, :previous_bidder_uid)
    previous_bid = Keyword.get(opts, :previous_bid, 0)

    payload = %{
      "auction" => auction_map,
      "previousHighestBidderUid" => previous_uid,
      "previousBid" => previous_bid
    }

    fan_out_auction(auction_map, "bid_placed", payload)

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
    fan_out_auction(auction_map, "settled", %{"auction" => auction_map})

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

  @doc "Broadcasts when a seller lists a new auction on a character hub."
  def listing_created(auction_map) when is_map(auction_map) do
    payload = %{"auction" => auction_map}

    Events.broadcast(character_topic(auction_map["characterId"]), "listing_created", payload)
    Events.broadcast(browse_topic(), "listing_created", payload)

    if Presenter.ending_soon?(auction_map) do
      Events.broadcast(ending_soon_topic(), "listing_created", payload)
    end

    :ok
  end

  @doc "Broadcasts when a seller cancels before any bids."
  def cancelled(auction_map) when is_map(auction_map) do
    fan_out_auction(auction_map, "cancelled", %{"auction" => auction_map})

    Events.broadcast(user_topic(auction_map["sellerUid"]), "listing_cancelled", %{
      "auction" => auction_map,
      "collectibleId" => auction_map["collectibleId"]
    })

    :ok
  end

  defp fan_out_auction(auction_map, event, payload) when is_map(auction_map) do
    Events.broadcast(auction_topic(auction_map["id"]), event, payload)
    Events.broadcast(character_topic(auction_map["characterId"]), event, payload)
    Events.broadcast(browse_topic(), event, payload)

    cond do
      event in ["settled", "cancelled"] ->
        Events.broadcast(ending_soon_topic(), event, payload)

      event == "bid_placed" and Presenter.ending_soon?(auction_map) ->
        Events.broadcast(ending_soon_topic(), event, payload)

      true ->
        :ok
    end

    :ok
  end
end
