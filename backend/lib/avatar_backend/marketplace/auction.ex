defmodule AvatarBackend.Marketplace.Auction do
  @moduledoc """
  Auction listing for an individually owned avatar within a centralized
  character marketplace collection.
  """
  @enforce_keys [
    :id,
    :character_id,
    :variation_id,
    :collectible_id,
    :seller_uid,
    :image_url,
    :status,
    :start_price,
    :current_bid,
    :bid_count,
    :starts_at,
    :ends_at,
    :created_at,
    :updated_at
  ]

  defstruct [
    :id,
    :character_id,
    :variation_id,
    :collectible_id,
    :seller_uid,
    :image_url,
    :title,
    :description,
    :status,
    :start_price,
    :current_bid,
    :highest_bidder_uid,
    :bid_count,
    :starts_at,
    :ends_at,
    :sold_at,
    :buyer_uid,
    :created_at,
    :updated_at
  ]

  @type t :: %__MODULE__{
          id: String.t(),
          character_id: String.t(),
          variation_id: String.t(),
          collectible_id: String.t(),
          seller_uid: String.t(),
          image_url: String.t(),
          title: String.t() | nil,
          description: String.t() | nil,
          status: :active | :sold | :cancelled | :expired,
          start_price: pos_integer(),
          current_bid: non_neg_integer(),
          highest_bidder_uid: String.t() | nil,
          bid_count: non_neg_integer(),
          starts_at: DateTime.t(),
          ends_at: DateTime.t(),
          sold_at: DateTime.t() | nil,
          buyer_uid: String.t() | nil,
          created_at: DateTime.t(),
          updated_at: DateTime.t()
        }

  @active_statuses [:active]

  def active?(%__MODULE__{status: status, ends_at: ends_at}) do
    status == :active and DateTime.compare(DateTime.utc_now(), ends_at) == :lt
  end

  def active_statuses, do: @active_statuses

  def minimum_bid(%__MODULE__{current_bid: 0, start_price: start_price}), do: start_price

  def minimum_bid(%__MODULE__{current_bid: current_bid}) do
    current_bid + bid_increment()
  end

  def bid_increment do
    Application.get_env(:avatar_backend, :marketplace_bid_increment, 1)
  end

  def default_duration_seconds do
    Application.get_env(:avatar_backend, :marketplace_auction_duration_seconds, 7 * 24 * 3600)
  end

  def to_map(%__MODULE__{} = auction) do
    AvatarBackend.Marketplace.Presenter.enrich_auction_map(%{
      "id" => auction.id,
      "characterId" => auction.character_id,
      "variationId" => auction.variation_id,
      "collectibleId" => auction.collectible_id,
      "sellerUid" => auction.seller_uid,
      "imageUrl" => auction.image_url,
      "title" => auction.title,
      "description" => auction.description,
      "status" => Atom.to_string(auction.status),
      "startPrice" => auction.start_price,
      "currentBid" => auction.current_bid,
      "highestBidderUid" => auction.highest_bidder_uid,
      "bidCount" => auction.bid_count,
      "startsAt" => datetime_to_iso(auction.starts_at),
      "endsAt" => datetime_to_iso(auction.ends_at),
      "soldAt" => datetime_to_iso(auction.sold_at),
      "buyerUid" => auction.buyer_uid,
      "createdAt" => datetime_to_iso(auction.created_at),
      "updatedAt" => datetime_to_iso(auction.updated_at),
      "minimumBid" => minimum_bid(auction),
      "active" => active?(auction)
    })
  end

  defp datetime_to_iso(%DateTime{} = dt), do: DateTime.to_iso8601(dt)
  defp datetime_to_iso(_), do: nil
end
