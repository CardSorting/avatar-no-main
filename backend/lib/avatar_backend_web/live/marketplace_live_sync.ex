defmodule AvatarBackendWeb.MarketplaceLiveSync do
  @moduledoc false

  import Phoenix.Component, only: [assign: 3]
  import Phoenix.LiveView, only: [connected?: 1, put_flash: 3]

  alias AvatarBackend.Credits
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.Broadcasts
  alias AvatarBackend.Events

  def subscribe_listing(socket, auction_id) when is_binary(auction_id) do
    if connected?(socket) do
      Events.subscribe(Broadcasts.auction_topic(auction_id))
    end

    socket
  end

  def subscribe_user(socket, user_id) when is_binary(user_id) do
    if connected?(socket) do
      Events.subscribe(Broadcasts.user_topic(user_id))
    end

    socket
  end

  def handle_auction_event(socket, %Phoenix.Socket.Broadcast{event: "bid_placed", payload: payload}) do
    case socket.assigns.live_action do
      :listing -> reload_listing(socket, payload, :bid)
      _ -> socket
    end
  end

  def handle_auction_event(socket, %Phoenix.Socket.Broadcast{event: "settled", payload: payload}) do
    case socket.assigns.live_action do
      :listing -> reload_listing(socket, payload, :settled)
      _ -> socket
    end
  end

  def handle_auction_event(socket, %Phoenix.Socket.Broadcast{event: "cancelled", payload: payload}) do
    case socket.assigns.live_action do
      :listing -> reload_listing(socket, payload, :cancelled)
      _ -> socket
    end
  end

  def handle_auction_event(socket, _broadcast), do: socket

  def handle_user_event(socket, %Phoenix.Socket.Broadcast{event: "outbid", payload: _payload}) do
    if socket.assigns.live_action == :my and is_binary(socket.assigns.user_id) do
      reload_my_activity(socket, put_flash(socket, :error, "You've been outbid — your credits were returned"))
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

  def handle_user_event(socket, _broadcast), do: socket

  defp reload_listing(socket, %{"auction" => auction}, reason) do
    current_id = get_in(socket.assigns, [:listing, "listing", "id"])

    if current_id != auction["id"] do
      socket
    else
      character_id = auction["characterId"]
      auction_id = auction["id"]
      user_id = socket.assigns.user_id
      was_winning = get_in(socket.assigns, [:listing, "listing", "highestBidderUid"]) == user_id

      case Marketplace.get_listing(character_id, auction_id) do
        {:ok, payload} ->
          listing = payload["listing"]
          now_winning = listing["highestBidderUid"] == user_id

          socket =
            socket
            |> assign(:listing, payload)
            |> assign(:bid_amount, listing["minimumBid"])
            |> assign(:credits, credits_for(socket))

          cond do
            reason == :bid and was_winning and not now_winning and listing["active"] ->
              put_flash(socket, :error, "You've been outbid — your credits were returned")

            reason == :settled ->
              put_flash(socket, :info, "This auction has ended")

            reason == :cancelled ->
              put_flash(socket, :info, "This listing was removed")

            true ->
              socket
          end

        _ ->
          socket
      end
    end
  end

  defp reload_my_activity(socket, socket_with_flash) do
    uid = socket.assigns.user_id

    with {:ok, selling} <- Marketplace.list_seller_auctions(uid),
         {:ok, bidding} <- Marketplace.list_bidder_auctions(uid),
         {:ok, saved} <- Marketplace.list_saved_auctions(uid) do
      socket_with_flash
      |> assign(:my_selling, selling)
      |> assign(:my_bidding, bidding)
      |> assign(:my_saved, saved)
      |> assign(:credits, credits_for(socket))
    else
      _ -> socket_with_flash
    end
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
