defmodule AvatarBackendWeb.MarketplaceLiveSync do
  @moduledoc """
  PubSub → assign bridge for marketplace LiveViews.

  ## Live UI policy

  * **Server assigns are the source of truth.** Every broadcast updates `@assigns`
    so LiveView can patch the DOM.
  * **`push_event` is not used for listing or stat content.** Timers use
    `phx-update="ignore"` only on countdown faces; hooks tick from `data-ends-at`.
  * **Poll loops are fallbacks** when the tab is hidden or a broadcast is missed.
  * **Duplicate topic delivery** (auction + character + ending_soon) is deduped
    per `{auction_id, event}` within a short window.
  """

  import Phoenix.Component, only: [assign: 3]
  import Phoenix.LiveView, only: [connected?: 1, put_flash: 3]

  alias AvatarBackend.Credits
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.{Broadcasts, Presenter}
  alias AvatarBackend.Events

  @auction_event_dedupe_ms 100

  def subscribe_character(socket, character_id) when is_binary(character_id) do
    if connected?(socket) do
      Events.subscribe(Broadcasts.character_topic(character_id))
    end

    socket
  end

  def subscribe_ending_soon_feed(socket) do
    if connected?(socket) do
      Events.subscribe(Broadcasts.ending_soon_topic())
    end

    socket
  end

  def subscribe_browse_feed(socket) do
    if connected?(socket) do
      Events.subscribe(Broadcasts.browse_topic())
    end

    socket
  end

  def subscribe_listing(socket, auction_id) when is_binary(auction_id) do
    if connected?(socket) do
      Events.subscribe(Broadcasts.auction_topic(auction_id))
    end

    socket
  end

  def subscribe_listings(socket, listings) when is_list(listings) do
    Enum.reduce(listings, socket, fn listing, acc ->
      case listing do
        %{"active" => true, "id" => id} when is_binary(id) -> subscribe_listing(acc, id)
        _ -> acc
      end
    end)
  end

  def subscribe_user(socket, user_id) when is_binary(user_id) do
    if connected?(socket) do
      Events.subscribe(Broadcasts.user_topic(user_id))
    end

    socket
  end

  def handle_auction_event(socket, %Phoenix.Socket.Broadcast{event: event, payload: payload})
      when event in ["bid_placed", "settled", "cancelled"] do
    auction_id = get_in(payload, ["auction", "id"])
    now = System.monotonic_time(:millisecond)

    if duplicate_auction_event?(socket, auction_id, event, now) do
      socket
    else
      reason =
        case event do
          "bid_placed" -> :bid
          "settled" -> :settled
          "cancelled" -> :cancelled
        end

      socket
      |> assign(:last_auction_event, {auction_id, event, now})
      |> dispatch_auction_event(payload, reason)
      |> refresh_overview_counts()
    end
  end

  def handle_auction_event(socket, _broadcast), do: socket

  def handle_listing_created(socket, %Phoenix.Socket.Broadcast{payload: payload}) do
    socket
    |> dispatch_listing_created(payload)
    |> refresh_overview_counts()
    |> touch_live_sync()
  end

  def handle_listing_created(socket, _broadcast), do: socket

  defp duplicate_auction_event?(socket, auction_id, event, now) when is_binary(auction_id) do
    case socket.assigns[:last_auction_event] do
      {^auction_id, ^event, ts} when now - ts < @auction_event_dedupe_ms -> true
      _ -> false
    end
  end

  defp duplicate_auction_event?(_socket, _auction_id, _event, _now), do: false

  defp dispatch_listing_created(socket, %{"auction" => auction}) do
    case socket.assigns.live_action do
      :character ->
        refresh_character_marketplace(socket)

      :ending_soon ->
        maybe_prepend_listing(socket, :listings, auction)

      :index ->
        socket
        |> maybe_prepend_listing_if(ending_soon_list?(socket), :listings, auction)
        |> prepend_index_preview(auction)
        |> patch_browse_character(auction)

      _ ->
        socket
    end
  end

  defp dispatch_listing_created(socket, _payload), do: socket

  defp dispatch_auction_event(socket, payload, reason) do
    case socket.assigns.live_action do
      :listing ->
        socket
        |> reload_listing(payload, reason)
        |> patch_listing_collection(payload, reason)
        |> patch_related_listings(payload, reason)

      action when action in [:character, :ending_soon] ->
        patch_listing_collection(socket, payload, reason)

      :index ->
        socket
        |> patch_index_listings(payload, reason)
        |> patch_index_sales(payload, reason)
        |> patch_index_preview(payload, reason)
        |> patch_browse_character_from_payload(payload, reason)

      :my ->
        patch_my_activity(socket, payload, reason)

      _ ->
        socket
    end
  end

  @doc "Marks a live PubSub sync so poll intervals back off briefly."
  def touch_live_sync(socket) do
    if connected?(socket), do: touch_live_sync_assign(socket), else: socket
  end

  @doc false
  def push_listing_updated(socket, _listing, _reason), do: touch_live_sync(socket)

  @doc false
  def push_live_stats(socket), do: socket

  def sync_wallet_and_badges(socket) do
    socket
    |> assign(:credits, credits_for(socket))
    |> assign_winning_count()
    |> touch_live_sync()
  end

  def handle_user_event(socket, %Phoenix.Socket.Broadcast{event: "outbid", payload: _payload}) do
    if is_binary(socket.assigns.user_id) do
      socket =
        socket
        |> assign_winning_count()
        |> assign(:credits, credits_for(socket))
        |> touch_live_sync()
        |> put_flash(:error, "You've been outbid — your credits were returned")

      if socket.assigns.live_action == :my do
        reload_my_activity(socket, socket)
      else
        socket
      end
    else
      socket
    end
  end

  def handle_user_event(socket, %Phoenix.Socket.Broadcast{event: "listing_first_bid", payload: _payload}) do
    if socket.assigns.live_action == :my and is_binary(socket.assigns.user_id) do
      reload_my_activity(socket, put_flash(socket, :info, "You received a new bid on your listing"))
    else
      socket
    end
  end

  def handle_user_event(socket, %Phoenix.Socket.Broadcast{event: "collectible_acquired", payload: payload}) do
    if is_binary(socket.assigns.user_id) do
      title = payload["title"] || "Avatar"

      socket_with_flash =
        socket
        |> reload_inventory()
        |> maybe_reload_won_listing(payload)
        |> put_flash(:info, "#{title} is in My avatars — tap My avatars in the menu to view it.")

      reload_my_activity(socket, socket_with_flash)
    else
      socket
    end
  end

  def handle_user_event(socket, %Phoenix.Socket.Broadcast{event: "collectible_sold", payload: payload}) do
    if is_binary(socket.assigns.user_id) do
      title = payload["title"] || "Avatar"

      socket_with_flash =
        socket
        |> reload_inventory()
        |> put_flash(:info, "#{title} sold — ownership transferred to the buyer.")

      reload_my_activity(socket, socket_with_flash)
    else
      socket
    end
  end

  def handle_user_event(socket, %Phoenix.Socket.Broadcast{event: "listing_cancelled", payload: _payload}) do
    if is_binary(socket.assigns.user_id) do
      reload_my_activity(socket, reload_inventory(socket))
    else
      socket
    end
  end

  def handle_user_event(socket, _broadcast), do: socket

  defp reload_inventory(socket) do
    uid = socket.assigns.user_id

    socket =
      case socket.assigns.live_action do
        :sell ->
          case Marketplace.list_sellable_collectibles(uid) do
            {:ok, sellable} -> assign(socket, :sellable, sellable)
            _ -> socket
          end

        _ ->
          socket
      end

    socket =
      if Map.has_key?(socket.assigns, :collection) do
        socket
        |> assign(:collection, AvatarBackend.Gacha.collection(uid))
        |> assign_inventory_summary(uid)
      else
        socket
      end

    if socket.assigns.live_action == :index do
      assign_inventory_summary(socket, uid)
    else
      socket
    end
  end

  defp assign_inventory_summary(socket, uid) do
    case Marketplace.collection_summary(uid) do
      {:ok, summary} -> assign(socket, :inventory_summary, summary)
      _ -> socket
    end
  end

  defp patch_listing_collection(socket, %{"auction" => auction}, reason) do
    socket
    |> patch_list_assign(:listings, auction, reason)
    |> maybe_refresh_character_hub(reason)
  end

  defp patch_listing_collection(socket, _payload, _reason), do: socket

  defp maybe_refresh_character_hub(socket, reason) when reason in [:settled, :cancelled] do
    refresh_character_marketplace(socket)
  end

  defp maybe_refresh_character_hub(socket, _reason), do: socket

  defp refresh_character_marketplace(socket) do
    character_id = get_in(socket.assigns, [:character, "character", "id"])

    if socket.assigns.live_action == :character and is_binary(character_id) do
      sort = parse_list_sort(socket.assigns[:sort])

      with {:ok, marketplace} <- Marketplace.get_character_marketplace(character_id),
           {:ok, listings} <- Marketplace.list_auctions(character_id, status: :active, sort: sort) do
        socket
        |> assign(:character, marketplace)
        |> assign(:listings, listings)
      else
        _ -> socket
      end
    else
      socket
    end
  end

  defp parse_list_sort("newest"), do: :newest
  defp parse_list_sort("price_asc"), do: :price_asc
  defp parse_list_sort("price_desc"), do: :price_desc
  defp parse_list_sort(_), do: :ending_soon

  defp patch_related_listings(socket, %{"auction" => auction}, reason) do
    patch_list_assign(socket, :related_listings, auction, reason)
  end

  defp patch_related_listings(socket, _payload, _reason), do: socket

  defp patch_index_listings(socket, %{"auction" => auction}, reason) do
    if socket.assigns[:index_feed] == "soon" do
      socket
      |> patch_list_assign(:listings, auction, reason)
      |> maybe_prepend_ending_soon(auction, reason)
    else
      socket
    end
  end

  defp patch_index_listings(socket, _payload, _reason), do: socket

  defp patch_index_sales(socket, %{"auction" => auction}, :settled) do
    if socket.assigns[:index_feed] == "sales" do
      with {:ok, fresh} <- resolve_listing_map(auction) do
        listings = socket.assigns[:listings] || []

        assign(
          socket,
          :listings,
          [fresh | Enum.reject(listings, &(&1["id"] == fresh["id"]))]
          |> Enum.take(24)
        )
      else
        _ -> socket
      end
    else
      socket
    end
  end

  defp patch_index_sales(socket, _payload, _reason), do: socket

  defp patch_index_preview(socket, %{"auction" => %{"id" => auction_id} = auction}, reason) do
    overview = socket.assigns[:overview]

    if overview && is_list(overview["endingSoon"]) &&
         Enum.any?(overview["endingSoon"], &(&1["id"] == auction_id)) do
      with {:ok, fresh} <- resolve_listing_map(auction) do
        new_preview =
          if drop_from_ending_soon_preview?(fresh, reason) do
            Enum.reject(overview["endingSoon"], &(&1["id"] == auction_id))
          else
            Enum.map(overview["endingSoon"], fn item ->
              if item["id"] == auction_id, do: fresh, else: item
            end)
          end

        socket
        |> assign(:overview, Map.put(overview, "endingSoon", new_preview))
        |> touch_live_sync()
      else
        _ -> socket
      end
    else
      socket
    end
  end

  defp patch_index_preview(socket, _payload, _reason), do: socket

  defp prepend_index_preview(socket, %{"id" => auction_id} = auction) do
    overview = socket.assigns[:overview]

    if overview && is_list(overview["endingSoon"]) &&
         socket.assigns[:index_feed] == "collections" do
      with {:ok, fresh} <- resolve_listing_map(auction),
           true <- fresh["active"] == true,
           true <- fresh["endingSoon"] == true,
           false <- Enum.any?(overview["endingSoon"], &(&1["id"] == auction_id)) do
        assign(socket, :overview, Map.put(overview, "endingSoon", [fresh | overview["endingSoon"]]))
      else
        _ -> socket
      end
    else
      socket
    end
  end

  defp patch_browse_character_from_payload(socket, %{"auction" => auction}, _reason) do
    patch_browse_character(socket, auction)
  end

  defp patch_browse_character_from_payload(socket, _payload, _reason), do: socket

  defp patch_browse_character(socket, %{"characterId" => character_id} = _auction)
       when is_binary(character_id) do
    if browse_collections_feed?(socket) do
      case Marketplace.browse_character_card(character_id) do
        {:ok, fresh} ->
          characters = socket.assigns[:characters] || []

          if Enum.any?(characters, &(&1["characterId"] == character_id)) do
            assign(
              socket,
              :characters,
              Enum.map(characters, fn card ->
                if card["characterId"] == character_id, do: fresh, else: card
              end)
            )
          else
            reload_browse_characters(socket)
          end

        _ ->
          socket
      end
    else
      socket
    end
  end

  defp patch_browse_character(socket, _auction), do: socket

  defp browse_collections_feed?(socket) do
    socket.assigns.live_action == :index and socket.assigns[:index_feed] not in ["soon", "sales"]
  end

  defp reload_browse_characters(socket) do
    category = socket.assigns[:category_filter] || ""

    opts =
      if category != "", do: [category: category], else: []

    case Marketplace.browse_characters(opts) do
      {:ok, characters} -> assign(socket, :characters, characters)
      _ -> socket
    end
  end

  defp maybe_prepend_listing_if(socket, false, _assign_key, _auction), do: socket

  defp maybe_prepend_listing_if(socket, true, assign_key, auction) do
    maybe_prepend_listing(socket, assign_key, auction)
  end

  defp maybe_prepend_listing(socket, assign_key, auction) do
    with {:ok, fresh} <- resolve_listing_map(auction),
         true <- fresh["active"] == true do
      listings = Map.get(socket.assigns, assign_key) || []

      if Enum.any?(listings, &(&1["id"] == fresh["id"])) do
        socket
      else
        assign(socket, assign_key, [fresh | listings])
      end
    else
      _ -> socket
    end
  end

  defp patch_my_activity(socket, %{"auction" => _auction}, reason)
       when reason in [:settled, :cancelled] do
    reload_my_activity(socket, socket)
  end

  defp patch_my_activity(socket, %{"auction" => auction}, reason) do
    socket
    |> patch_list_assign(:my_bidding, auction, reason)
    |> patch_list_assign(:my_saved, auction, reason)
    |> then(fn sock ->
      if sock.assigns[:user_id] == auction["sellerUid"] do
        patch_list_assign(sock, :my_selling, auction, reason)
      else
        sock
      end
    end)
  end

  defp patch_my_activity(socket, _payload, _reason), do: socket

  defp patch_list_assign(socket, assign_key, %{"id" => auction_id} = auction, reason) do
    listings = Map.get(socket.assigns, assign_key) || []

    if Enum.any?(listings, &(&1["id"] == auction_id)) do
      with {:ok, fresh} <- resolve_listing_map(auction) do
        updated_listings =
          if remove_listing_from_feed?(socket, assign_key, fresh, reason) do
            Enum.reject(listings, &(&1["id"] == auction_id))
          else
            Enum.map(listings, fn item -> if item["id"] == auction_id, do: fresh, else: item end)
          end

        socket
        |> assign(assign_key, updated_listings)
        |> push_listing_updated(fresh, reason)
      else
        _ -> socket
      end
    else
      socket
    end
  end

  defp remove_listing_from_feed?(socket, assign_key, listing, reason)
       when assign_key in [:listings, :related_listings] do
    inactive? = reason in [:settled, :cancelled] or listing["active"] == false

    cond do
      assign_key == :related_listings -> inactive?
      ending_soon_list?(socket) -> inactive? or listing["endingSoon"] != true
      socket.assigns.live_action == :character -> inactive?
      true -> false
    end
  end

  defp remove_listing_from_feed?(_socket, :my_bidding, listing, reason) do
    reason in [:settled, :cancelled] or listing["active"] == false
  end

  defp remove_listing_from_feed?(_socket, _assign_key, _listing, _reason), do: false

  defp maybe_prepend_ending_soon(socket, %{"id" => auction_id} = auction, :bid) do
    listings = socket.assigns[:listings] || []

    if Enum.any?(listings, &(&1["id"] == auction_id)) do
      socket
    else
      with {:ok, fresh} <- resolve_listing_map(auction),
           true <- fresh["active"] == true,
           true <- fresh["endingSoon"] == true do
        assign(socket, :listings, [fresh | listings])
      else
        _ -> socket
      end
    end
  end

  defp maybe_prepend_ending_soon(socket, _auction, _reason), do: socket

  defp drop_from_ending_soon_preview?(listing, reason) do
    reason in [:settled, :cancelled] or listing["active"] == false or listing["endingSoon"] != true
  end

  defp ending_soon_list?(socket) do
    socket.assigns.live_action == :ending_soon or
      (socket.assigns.live_action == :index and socket.assigns[:index_feed] == "soon")
  end

  defp refresh_overview_counts(socket) do
    if Map.has_key?(socket.assigns, :ending_soon_count) or Map.has_key?(socket.assigns, :overview) do
      case Marketplace.overview() do
        {:ok, overview} ->
          socket
          |> assign(:ending_soon_count, overview["endingSoonCount"])
          |> then(fn sock ->
            if Map.has_key?(sock.assigns, :overview) do
              assign(sock, :overview, overview)
            else
              sock
            end
          end)
          |> touch_live_sync()

        _ ->
          socket
      end
    else
      socket
    end
  end

  defp reload_listing(socket, %{"auction" => %{"id" => auction_id} = auction}, reason) do
    current_id = get_in(socket.assigns, [:listing, "listing", "id"])

    if current_id != auction_id do
      socket
    else
      user_id = socket.assigns.user_id
      was_winning = get_in(socket.assigns, [:listing, "listing", "highestBidderUid"]) == user_id

      with {:ok, listing} <- resolve_listing_map(auction) do
        now_winning = listing["highestBidderUid"] == user_id

        socket =
          socket
          |> assign_listing_map(listing)
          |> assign(:bid_amount, listing["minimumBid"])
          |> assign(:credits, credits_for(socket))

        socket =
          cond do
            reason == :bid and was_winning and not now_winning and listing["active"] ->
              put_flash(socket, :error, "You've been outbid — your credits were returned")

            reason == :settled ->
              settled_flash(socket, listing, user_id)

            reason == :cancelled ->
              put_flash(socket, :info, "This listing was removed")

            true ->
              socket
          end

        socket
        |> touch_live_sync()
        |> push_listing_updated(listing, reason)
        |> maybe_push_live_stats(reason, was_winning, now_winning, listing)
      else
        _ -> socket
      end
    end
  end

  defp maybe_push_live_stats(socket, :bid, was_winning, now_winning, %{"active" => true})
       when was_winning != now_winning do
    socket |> assign_winning_count() |> touch_live_sync()
  end

  defp maybe_push_live_stats(socket, _reason, _was, _now, _listing), do: socket

  defp reload_my_activity(socket, socket_with_flash) do
    uid = socket.assigns.user_id

    with {:ok, selling} <- Marketplace.list_seller_auctions(uid),
         {:ok, bidding} <- Marketplace.list_bidder_auctions(uid),
         {:ok, saved} <- Marketplace.list_saved_auctions(uid),
         {:ok, purchases} <- Marketplace.list_buyer_purchases(uid),
         {:ok, sales} <- Marketplace.list_seller_sales(uid) do
      socket_with_flash
      |> assign(:my_selling, selling)
      |> assign(:my_bidding, bidding)
      |> assign(:my_saved, saved)
      |> assign(:my_purchases, purchases)
      |> assign(:my_sales, sales)
      |> assign(:winning_count, length(bidding))
      |> assign(:credits, credits_for(socket))
      |> touch_live_sync()
    else
      _ -> socket_with_flash
    end
  end

  defp settled_flash(socket, %{"status" => "sold", "buyerUid" => buyer}, user_id)
       when buyer == user_id do
    put_flash(
      socket,
      :info,
      "You won! Open My avatars to view it, or check Purchases in My activity."
    )
  end

  defp settled_flash(socket, %{"status" => "sold", "sellerUid" => seller} = _listing, user_id)
       when seller == user_id do
    put_flash(
      socket,
      :info,
      "Sale complete — credits added to your balance. See details under Sales in My activity."
    )
  end

  defp settled_flash(socket, %{"status" => "expired"}, _user_id) do
    put_flash(socket, :info, "This auction ended with no bids.")
  end

  defp settled_flash(socket, _listing, _user_id) do
    put_flash(socket, :info, "This auction has ended.")
  end

  defp maybe_reload_won_listing(socket, %{"auctionId" => auction_id, "characterId" => character_id}) do
    if socket.assigns.live_action == :listing and
         get_in(socket.assigns, [:listing, "listing", "id"]) == auction_id do
      case Marketplace.get_listing(character_id, auction_id) do
        {:ok, payload} ->
          socket
          |> assign(:listing, payload)
          |> assign(:bid_amount, payload["listing"]["minimumBid"])

        _ ->
          socket
      end
    else
      socket
    end
  end

  defp maybe_reload_won_listing(socket, _payload), do: socket

  defp assign_winning_count(socket) do
    case Marketplace.list_bidder_auctions(socket.assigns.user_id) do
      {:ok, bidding} -> assign(socket, :winning_count, length(bidding))
      _ -> assign(socket, :winning_count, 0)
    end
  end

  defp assign_listing_map(socket, listing) do
    case socket.assigns.listing do
      %{"character" => _} = payload -> assign(socket, :listing, Map.put(payload, "listing", listing))
      _ -> socket
    end
  end

  defp resolve_listing_map(%{"priceLabel" => _} = auction), do: {:ok, auction}

  defp resolve_listing_map(auction) when is_map(auction) do
    {:ok, Presenter.enrich_auction_map(auction)}
  end

  defp touch_live_sync_assign(socket) do
    assign(socket, :last_live_sync_at, System.monotonic_time(:millisecond))
  end

  defp credits_for(socket) do
    case socket.assigns.user_id do
      uid when is_binary(uid) and uid != "" ->
        case Credits.get_user_credits(uid, nil) do
          {:ok, %{credits_remaining: balance}} -> balance
          _ -> nil
        end

      _ ->
        nil
    end
  end
end
