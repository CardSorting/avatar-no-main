defmodule AvatarBackend.Marketplace.Presenter do
  @moduledoc """
  Human-friendly labels for marketplace data — mirrors familiar auction UX copy
  (eBay, OpenSea collections, game item markets).
  """
  alias AvatarBackend.Marketplace.Auction

  @ending_soon_threshold_seconds 3600

  def enrich_auction(%Auction{} = auction) do
    auction
    |> Auction.to_map()
    |> enrich_auction_map()
  end

  def enrich_auction_map(map) when is_map(map) do
    map
    |> Map.put("statusLabel", status_label(map))
    |> Map.put("timeRemainingLabel", time_remaining_label(map["endsAt"], map["status"]))
    |> Map.put("priceLabel", price_label(map))
    |> Map.put("bidActionLabel", bid_action_label(map))
    |> Map.put("endingSoon", ending_soon?(map))
    |> Map.put("ended", ended?(map))
  end

  def enrich_hub_map(map) when is_map(map) do
    map
    |> Map.put("listingsLabel", listings_label(map["activeAuctions"]))
    |> Map.put("salesLabel", sales_label(map["totalSold"]))
    |> Map.put("floorPriceLabel", floor_price_label(map["floorPrice"]))
  end

  def status_label(%{"status" => "active"} = map) do
    if ended?(map), do: "Ended — awaiting settlement", else: "Live auction"
  end

  def status_label(%{"status" => "sold"}), do: "Sold"
  def status_label(%{"status" => "cancelled"}), do: "Cancelled"
  def status_label(%{"status" => "expired"}), do: "Ended — no sale"
  def status_label(_), do: "Unknown"

  def price_label(%{"currentBid" => 0, "startPrice" => start}) do
    "Starting bid · #{format_credits(start)}"
  end

  def price_label(%{"currentBid" => bid}) do
    "Current bid · #{format_credits(bid)}"
  end

  def bid_action_label(%{"currentBid" => 0, "minimumBid" => min}) do
    "Place opening bid · #{format_credits(min)}"
  end

  def bid_action_label(%{"minimumBid" => min}) do
    "Place bid · #{format_credits(min)} or more"
  end

  def time_remaining_label(nil, _), do: "—"

  def time_remaining_label(ends_at, status) when is_binary(ends_at) do
    case DateTime.from_iso8601(ends_at) do
      {:ok, dt, _} -> time_remaining_label(dt, status)
      _ -> "—"
    end
  end

  def time_remaining_label(%DateTime{} = ends_at, status) do
    cond do
      status in ["sold", "cancelled", "expired"] ->
        "Closed"

      DateTime.compare(DateTime.utc_now(), ends_at) != :lt ->
        "Ended"

      true ->
        format_duration(DateTime.diff(ends_at, DateTime.utc_now(), :second))
    end
  end

  def ending_soon?(%{"endsAt" => ends_at, "status" => "active"}) when is_binary(ends_at) do
    case DateTime.from_iso8601(ends_at) do
      {:ok, dt, _} ->
        seconds = DateTime.diff(dt, DateTime.utc_now(), :second)
        seconds > 0 and seconds <= @ending_soon_threshold_seconds

      _ ->
        false
    end
  end

  def ending_soon?(_), do: false

  def ended?(%{"status" => "active", "endsAt" => ends_at}) when is_binary(ends_at) do
    case DateTime.from_iso8601(ends_at) do
      {:ok, dt, _} -> DateTime.compare(DateTime.utc_now(), dt) != :lt
      _ -> false
    end
  end

  def ended?(_), do: false

  def listings_label(0), do: "No listings yet"
  def listings_label(1), do: "1 live listing"
  def listings_label(count) when is_integer(count), do: "#{count} live listings"

  def sales_label(0), do: "No sales yet"
  def sales_label(1), do: "1 sold"
  def sales_label(count) when is_integer(count), do: "#{count} sold"

  def floor_price_label(nil), do: "No floor price"
  def floor_price_label(price) when is_integer(price), do: "Floor · #{format_credits(price)}"

  def format_credits(amount) when is_integer(amount) do
    "#{amount} #{if amount == 1, do: "credit", else: "credits"}"
  end

  defp format_duration(seconds) when seconds < 60, do: "#{seconds}s left"

  defp format_duration(seconds) when seconds < 3600 do
    minutes = div(seconds, 60)
    "#{minutes}m left"
  end

  defp format_duration(seconds) when seconds < 86_400 do
    hours = div(seconds, 3600)
    minutes = div(rem(seconds, 3600), 60)
    if minutes > 0, do: "#{hours}h #{minutes}m left", else: "#{hours}h left"
  end

  defp format_duration(seconds) do
    days = div(seconds, 86_400)
    hours = div(rem(seconds, 86_400), 3600)
    if hours > 0, do: "#{days}d #{hours}h left", else: "#{days}d left"
  end
end
