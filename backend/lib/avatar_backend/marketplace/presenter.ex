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
    |> Map.put("cardActionLabel", card_action_label(map))
    |> Map.put("soldAtLabel", sold_at_label(map["soldAt"]))
    |> Map.put("endsAtLabel", ends_at_label(map["endsAt"], map["status"]))
    |> Map.put("minimumBidLabel", minimum_bid_label(map["minimumBid"]))
    |> Map.put("endingSoon", ending_soon?(map))
    |> Map.put("ended", ended?(map))
  end

  def enrich_hub_map(map) when is_map(map) do
    map
    |> Map.put("listingsLabel", listings_label(map["activeAuctions"]))
    |> Map.put("salesLabel", sales_label(map["totalSold"]))
    |> Map.put("floorPriceLabel", floor_price_label(map["floorPrice"]))
  end

  @doc "Plain-language inventory state for a user's owned avatar (Forge / collection API)."
  def inventory_listing_status_label("listed"), do: "For sale"
  def inventory_listing_status_label("owned"), do: "In your inventory"
  def inventory_listing_status_label("generating"), do: "Generating image"
  def inventory_listing_status_label(_), do: "In your inventory"

  @doc "Primary action label on inventory cards — mirrors game-market item rows."
  def inventory_action_label("listed"), do: "View your listing"
  def inventory_action_label("owned"), do: "Sell on marketplace"
  def inventory_action_label("generating"), do: "View progress"
  def inventory_action_label(_), do: "View in marketplace"

  @doc "Short pill copy for Forge collection cards."
  def inventory_status_pill("listed"), do: "For sale"
  def inventory_status_pill("owned"), do: "Yours"
  def inventory_status_pill("generating"), do: "Generating"
  def inventory_status_pill(_), do: "Yours"

  def status_label(%{"status" => "active"} = map) do
    cond do
      ended?(map) -> "Auction ended"
      ending_soon?(map) -> "Closing soon"
      true -> "Live auction"
    end
  end

  def status_label(%{"status" => "sold"}), do: "Sold"
  def status_label(%{"status" => "cancelled"}), do: "Cancelled"
  def status_label(%{"status" => "expired"}), do: "Ended with no bids"
  def status_label(_), do: "Unavailable"

  def price_label(%{"currentBid" => 0, "startPrice" => start}) do
    "Starts at #{format_credits(start)}"
  end

  def price_label(%{"currentBid" => bid}) do
    "High bid #{format_credits(bid)}"
  end

  def bid_action_label(%{"currentBid" => 0, "minimumBid" => _min}), do: "Place opening bid"

  def bid_action_label(_), do: "Place bid"

  def card_action_label(%{"status" => "sold"}), do: "View sale"
  def card_action_label(%{"active" => false}), do: "View listing"
  def card_action_label(_), do: "View & bid"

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

  def listings_label(0), do: "Nothing for sale"
  def listings_label(1), do: "1 for sale"
  def listings_label(count) when is_integer(count), do: "#{count} for sale"

  def sales_label(0), do: "No sales yet"
  def sales_label(1), do: "1 sold"
  def sales_label(count) when is_integer(count), do: "#{count} sold"

  def floor_price_label(nil), do: "No listings yet"
  def floor_price_label(price) when is_integer(price), do: "From #{format_credits(price)}"

  def items_for_sale_label(0), do: "No items for sale"
  def items_for_sale_label(1), do: "1 item for sale"
  def items_for_sale_label(count) when is_integer(count), do: "#{count} items for sale"

  def bid_count_label(0), do: "No bids yet"
  def bid_count_label(1), do: "1 bid"
  def bid_count_label(count) when is_integer(count), do: "#{count} bids"

  def sold_price_label(%{"currentBid" => bid}) when is_integer(bid) and bid > 0 do
    "Sold for #{format_credits(bid)}"
  end

  def sold_price_label(%{"startPrice" => start}) when is_integer(start) do
    "Sold for #{format_credits(start)}"
  end

  def sold_price_label(_), do: "Sold"

  def sold_at_label(nil), do: "Recently sold"

  def sold_at_label(sold_at) when is_binary(sold_at) do
    case DateTime.from_iso8601(sold_at) do
      {:ok, dt, _} -> format_relative_past(dt)
      _ -> "Recently sold"
    end
  end

  def sold_at_label(_), do: "Recently sold"

  def credits_balance_label(nil), do: nil

  def credits_balance_label(balance) when is_integer(balance) do
    "#{format_credit_amount(balance)} #{if balance == 1, do: "credit", else: "credits"} available"
  end

  @doc "Comma-formatted credit amount without the unit suffix."
  def format_credit_amount(amount) when is_integer(amount) and amount >= 0 do
    amount
    |> Integer.to_string()
    |> add_thousands_separator()
  end

  @doc "Short label for forge pack pricing."
  def pack_open_cost_label(cost) when is_integer(cost) and cost > 0 do
    "#{format_credit_amount(cost)} credits per pack"
  end

  @doc "Compact price tag for buttons and badges."
  def pack_price_tag(cost) when is_integer(cost) and cost > 0 do
    "#{format_credit_amount(cost)} credits"
  end

  @doc "How many packs the current balance can afford."
  def packs_affordable_label(balance, pack_cost)
      when is_integer(balance) and is_integer(pack_cost) and pack_cost > 0 do
    packs = div(balance, pack_cost)
    "#{format_credit_amount(packs)} #{if packs == 1, do: "pack", else: "packs"} ready to open"
  end

  @doc "Percent of account credit limit currently in use (0–100)."
  def credit_limit_percent(balance, limit)
      when is_integer(balance) and is_integer(limit) and limit > 0 do
    balance |> min(limit) |> Kernel.*(100) |> div(limit) |> min(100)
  end

  def credit_limit_percent(_, _), do: 0

  @doc "Plain-language limit line for wallet bars."
  def credit_limit_label(balance, limit)
      when is_integer(balance) and is_integer(limit) and limit > 0 do
    "#{format_credit_amount(balance)} of #{format_credit_amount(limit)} credit limit"
  end

  def credit_limit_label(_, _), do: nil

  @doc "Warning when balance is below pack cost (mirrors marketplace bid warnings)."
  def forge_low_balance_message(balance, pack_cost)
      when is_integer(balance) and is_integer(pack_cost) and pack_cost > 0 and balance < pack_cost do
    "You need #{format_credits(pack_cost)} to open a pack — you have #{format_credits(balance)}."
  end

  def forge_low_balance_message(_, _), do: nil

  @doc "Checkout preview before opening a pack (App Store-style)."
  def forge_pack_checkout_summary(balance, pack_cost)
      when is_integer(balance) and is_integer(pack_cost) and pack_cost > 0 and balance >= pack_cost do
    remaining = balance - pack_cost
    "You will spend #{format_credits(pack_cost)} · #{format_credit_amount(remaining)} credits left after"
  end

  def forge_pack_checkout_summary(_, _), do: nil

  @doc "Success toast after a pack opens."
  def forge_pull_success_message(display_name, pack_cost)
      when is_binary(display_name) and is_integer(pack_cost) and pack_cost > 0 do
    "Opened #{display_name} · #{format_credits(pack_cost)} spent"
  end

  def forge_pull_success_message(display_name, _) when is_binary(display_name),
    do: "Opened a pack — #{display_name}"

  @doc "Receipt line on the batch progress page after a charged pull."
  def batch_receipt_label(cost) when is_integer(cost) and cost > 0 do
    "#{format_credits(cost)} spent on this pack"
  end

  def batch_receipt_label(_), do: nil

  @doc "Status-specific guidance on the batch progress page."
  def batch_progress_copy(%{"status" => "completed"}) do
    "Your avatar is ready — find it in My avatars or sell it on the marketplace."
  end

  def batch_progress_copy(%{"status" => "failed"}) do
    "Something went wrong while generating your avatar. Credits were refunded to your balance."
  end

  def batch_progress_copy(%{"status" => "cancelled"}) do
    "This pack was cancelled. Credits were refunded to your balance."
  end

  def batch_progress_copy(%{"status" => status}) when status in ["queued", "running", "processing"] do
    "We're generating your avatar — this usually takes about a minute. You can leave and check My avatars later."
  end

  def batch_progress_copy(_), do: "Live progress for your pack opening."

  @doc "Human-readable batch status for pills and headings."
  def batch_status_label(%{"status" => "completed"}), do: "Ready"
  def batch_status_label(%{"status" => "failed"}), do: "Failed"
  def batch_status_label(%{"status" => "cancelled"}), do: "Cancelled"
  def batch_status_label(%{"status" => "queued"}), do: "Queued"
  def batch_status_label(%{"status" => status}) when status in ["running", "processing"], do: "Generating"
  def batch_status_label(%{"status" => status}) when is_binary(status), do: String.capitalize(status)
  def batch_status_label(_), do: "In progress"

  @doc "Bundle value expressed as pack opens."
  def bundle_pack_equivalent(credits, pack_cost)
      when is_integer(credits) and is_integer(pack_cost) and pack_cost > 0 do
    packs = div(credits, pack_cost)
    "≈ #{format_credit_amount(packs)} #{if packs == 1, do: "pack", else: "packs"} at #{format_credit_amount(pack_cost)} credits each"
  end

  @doc "Plain-language stock status for case cards."
  def case_stock_status(%{exhausted: true}), do: "Sold out"

  def case_stock_status(%{packs_remaining: remaining, packs_total: total})
      when is_integer(remaining) and remaining > 0 do
    "#{remaining} of #{total} packs left"
  end

  def case_stock_status(_), do: "Unavailable"

  @doc "Secondary stock detail for case cards."
  def case_stock_detail(%{remaining: remaining, capacity: capacity, exhausted: false})
      when is_integer(remaining) and is_integer(capacity) do
    "#{format_credit_amount(remaining)} cards remaining in this case"
  end

  def case_stock_detail(%{exhausted: true}), do: "This case has been fully opened"
  def case_stock_detail(_), do: nil

  @doc "Secondary forge wallet line: pack price, affordable packs, and account cap."
  def forge_wallet_meta(balance, limit, pack_cost)
      when is_integer(balance) and is_integer(limit) and is_integer(pack_cost) and pack_cost > 0 do
    packs = div(balance, pack_cost)

    [
      pack_open_cost_label(pack_cost),
      "#{format_credit_amount(packs)} #{if packs == 1, do: "pack", else: "packs"} you can open",
      "Limit #{format_credit_amount(limit)} credits"
    ]
    |> Enum.join(" · ")
  end

  @doc "User-facing bid position on a live listing (eBay-style)."
  def bid_position(user_id, %{"status" => "sold", "buyerUid" => buyer} = _listing)
      when is_binary(user_id) and user_id != "" and buyer == user_id do
    {:won, "You won — avatar added to your inventory"}
  end

  def bid_position(user_id, %{"status" => "sold", "sellerUid" => seller} = _listing)
      when is_binary(user_id) and user_id != "" and seller == user_id do
    {:sold_as_seller, "You sold this avatar"}
  end

  def bid_position(user_id, %{"active" => true, "highestBidderUid" => bidder})
      when is_binary(user_id) and user_id != "" and bidder == user_id do
    {:winning, "You're the high bidder"}
  end

  def bid_position(user_id, %{"active" => true, "sellerUid" => seller})
      when is_binary(user_id) and user_id != "" and seller == user_id do
    {:owner, "Your listing"}
  end

  def bid_position(_user_id, %{"active" => true}), do: {:open, nil}
  def bid_position(_, _), do: {:closed, nil}

  @doc "One-line inventory summary for My avatars header."
  def inventory_summary_label(total, listed, generating \\ 0)
      when is_integer(total) and is_integer(listed) and is_integer(generating) do
    ready = total - listed - generating

    cond do
      total == 0 -> "No avatars yet"
      generating > 0 and ready == 0 and listed == 0 ->
        "#{generating} #{if generating == 1, do: "avatar", else: "avatars"} generating"

      listed == 0 and generating == 0 ->
        "#{total} #{if total == 1, do: "avatar", else: "avatars"} ready in your inventory"

      true ->
        parts =
          []
          |> maybe_summary_part(ready > 0, "#{ready} ready")
          |> maybe_summary_part(generating > 0, "#{generating} generating")
          |> maybe_summary_part(listed > 0, "#{listed} for sale")

        "#{total} avatars · " <> Enum.join(parts, " · ")
    end
  end

  defp maybe_summary_part(parts, true, label), do: parts ++ [label]
  defp maybe_summary_part(parts, false, _label), do: parts

  def auction_duration_label do
    seconds = Auction.default_duration_seconds()

    cond do
      seconds >= 86_400 and rem(seconds, 86_400) == 0 ->
        days = div(seconds, 86_400)
        "Runs for #{days} #{if days == 1, do: "day", else: "days"}"

      seconds >= 3600 ->
        hours = div(seconds, 3600)
        "Runs for #{hours} #{if hours == 1, do: "hour", else: "hours"}"

      true ->
        "Runs for #{seconds} seconds"
    end
  end

  def credits_shortage_label(balance, minimum) when is_integer(balance) and is_integer(minimum) do
    if balance < minimum do
      "You need at least #{format_credits(minimum)} to bid. Your balance is #{format_credits(balance)}."
    else
      nil
    end
  end

  def credits_shortage_label(_, _), do: nil

  def max_bid_hint(balance, minimum) when is_integer(balance) and is_integer(minimum) do
    if balance >= minimum do
      "You can bid up to #{format_credits(balance)} with your current balance."
    else
      nil
    end
  end

  def max_bid_hint(_, _), do: nil

  def ending_soon_count_label(0), do: nil
  def ending_soon_count_label(1), do: "1 closing soon"
  def ending_soon_count_label(count) when is_integer(count), do: "#{count} closing soon"

  def sell_summary_label(start_price) when is_integer(start_price) do
    "Buyers can open at #{format_credits(start_price)}. #{auction_duration_label()}."
  end

  def sell_summary_label(_), do: auction_duration_label()

  def starting_price_fact(%{"currentBid" => 0, "startPrice" => start}) do
    format_credits(start)
  end

  def starting_price_fact(%{"startPrice" => start}) do
    format_credits(start)
  end

  def starting_price_fact(_), do: "—"

  def high_bid_fact(%{"currentBid" => 0}), do: "No bids yet"
  def high_bid_fact(%{"currentBid" => bid}), do: format_credits(bid)
  def high_bid_fact(_), do: "—"

  @doc "Elapsed fraction of an active auction (0.0–1.0) for progress UI."
  def auction_progress(%{"status" => "active", "startsAt" => starts_at, "endsAt" => ends_at})
      when is_binary(starts_at) and is_binary(ends_at) do
    with {:ok, start_dt, _} <- DateTime.from_iso8601(starts_at),
         {:ok, end_dt, _} <- DateTime.from_iso8601(ends_at) do
      total = DateTime.diff(end_dt, start_dt, :second)
      elapsed = DateTime.diff(DateTime.utc_now(), start_dt, :second)

      cond do
        total <= 0 -> 1.0
        elapsed <= 0 -> 0.0
        elapsed >= total -> 1.0
        true -> elapsed / total
      end
    else
      _ -> nil
    end
  end

  def auction_progress(_), do: nil

  def minimum_bid_label(nil), do: "—"
  def minimum_bid_label(amount) when is_integer(amount), do: format_credits(amount)

  def ends_at_label(nil, _), do: "—"

  def ends_at_label(ends_at, status) when is_binary(ends_at) do
    case DateTime.from_iso8601(ends_at) do
      {:ok, dt, _} -> ends_at_label(dt, status)
      _ -> "—"
    end
  end

  def ends_at_label(%DateTime{} = dt, status) do
    cond do
      status in ["sold", "cancelled", "expired"] ->
        "Closed"

      DateTime.compare(DateTime.utc_now(), dt) != :lt ->
        "Ended"

      true ->
        "Ends #{Calendar.strftime(dt, "%a %-I:%M %p")}"
    end
  end

  def ends_at_label(_, _), do: "—"

  def format_credits(amount) when is_integer(amount) do
    "#{format_credit_amount(amount)} #{if amount == 1, do: "credit", else: "credits"}"
  end

  defp add_thousands_separator(str) do
    str
    |> String.graphemes()
    |> Enum.reverse()
    |> Enum.chunk_every(3)
    |> Enum.map(&Enum.join/1)
    |> Enum.join(",")
    |> String.reverse()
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

  defp format_relative_past(%DateTime{} = dt) do
    seconds = DateTime.diff(DateTime.utc_now(), dt, :second)

    cond do
      seconds < 60 -> "Sold just now"
      seconds < 3600 -> "Sold #{div(seconds, 60)}m ago"
      seconds < 86_400 -> "Sold #{div(seconds, 3600)}h ago"
      seconds < 604_800 -> "Sold #{div(seconds, 86_400)}d ago"
      true -> "Sold on #{Calendar.strftime(dt, "%b %-d")}"
    end
  end

  @doc "Compact listing payload for instant client-side marketplace patches."
  def listing_event(listing, viewer_uid \\ nil) when is_map(listing) do
    listing = if Map.has_key?(listing, "priceLabel"), do: listing, else: enrich_auction_map(listing)

    {bid_position, bid_position_label} = bid_position(viewer_uid, listing)

    %{
      "id" => listing["id"],
      "characterId" => listing["characterId"],
      "priceLabel" => listing["priceLabel"],
      "purchaseMetaLabel" => purchase_meta_label(listing),
      "cardMetaLabel" => card_meta_label(listing),
      "minimumBid" => listing["minimumBid"],
      "minimumBidLabel" => listing["minimumBidLabel"],
      "bidCount" => listing["bidCount"],
      "currentBid" => listing["currentBid"],
      "status" => listing["status"],
      "statusLabel" => listing["statusLabel"],
      "active" => listing["active"],
      "endingSoon" => listing["endingSoon"],
      "endsAt" => listing["endsAt"],
      "startsAt" => listing["startsAt"],
      "cardActionLabel" => listing["cardActionLabel"],
      "bidActionLabel" => listing["bidActionLabel"],
      "bidPosition" => Atom.to_string(bid_position),
      "bidPositionLabel" => bid_position_label,
      "viewerWinning" => viewer_winning?(listing, viewer_uid),
      "viewerOwner" => viewer_uid != nil and listing["sellerUid"] == viewer_uid
    }
  end

  defp purchase_meta_label(%{"status" => "sold"} = listing) do
    "#{bid_count_label(listing["bidCount"] || 0)} · #{listing["soldAtLabel"] || "Recently sold"}"
  end

  defp purchase_meta_label(listing) do
    "#{bid_count_label(listing["bidCount"] || 0)} · #{listing["timeRemainingLabel"]}"
  end

  defp card_meta_label(%{"status" => "sold"} = listing) do
    listing["soldAtLabel"] || "Recently sold"
  end

  defp card_meta_label(listing) do
    "#{bid_count_label(listing["bidCount"] || 0)} · #{listing["timeRemainingLabel"]}"
  end

  defp viewer_winning?(listing, uid) when is_binary(uid) do
    listing["active"] and listing["highestBidderUid"] == uid
  end

  defp viewer_winning?(_, _), do: false
end
