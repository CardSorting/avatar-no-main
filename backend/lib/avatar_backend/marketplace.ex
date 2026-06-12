defmodule AvatarBackend.Marketplace do
  @moduledoc """
  Avatar auction marketplace organized by centralized base-character collections.

  Each base character (e.g. `cipher_nine`) has one shared marketplace collection.
  User listings live under that character — never in per-user character collections.
  """
  require Logger

  alias AvatarBackend.Gacha.{Catalog, Registry}
  alias AvatarBackend.Ledger
  alias AvatarBackend.Ledger.Accounts
  alias AvatarBackend.Marketplace.{
    Auction,
    Broadcasts,
    CharacterHub,
    Presenter,
    PriceHistory,
    SavedListings,
    Store
  }

  alias AvatarBackend.RateLimiter

  @doc "Lists persisted character hubs (characters with at least one historical listing)."
  def list_characters do
    store().list_character_hubs()
  end

  @doc """
  Browse all base characters from the catalog merged with marketplace stats.

  Familiar pattern: every collection is visible even when empty (OpenSea-style).
  """
  def browse_characters(opts \\ []) do
    category = Keyword.get(opts, :category)

    with {:ok, index} <- Catalog.load_index() do
      hubs_by_id =
        store().list_character_hubs()
        |> Map.new(&{&1.character_id, &1})

      characters =
        index.characters
        |> maybe_filter_category(category)
        |> Enum.map(fn character ->
          hub = Map.get(hubs_by_id, character.id)
          active = store().list_auctions(character.id, status: :active)
          CharacterHub.browse_map(character, hub, hub_stats(active))
        end)
        |> Enum.sort_by(&{&1["activeAuctions"] * -1, &1["name"]})

      {:ok, characters}
    end
  end

  @doc "Marketplace home overview — totals and quick navigation hints."
  def overview do
    active = store().list_all_auctions(status: :active)
    ending_soon = store().list_all_auctions(status: :active, ending_soon: true)
    recent_sales = store().list_recent_sales(8)
    sold_auctions = store().list_all_auctions(status: :sold)
    names = character_name_index()

    {:ok,
     %{
       "activeListings" => length(active),
       "endingSoonCount" => length(ending_soon),
       "charactersWithListings" => active |> Enum.map(& &1.character_id) |> Enum.uniq() |> length(),
       "recentSalesCount" => length(sold_auctions),
       "recentSales" =>
         recent_sales |> Enum.map(&Auction.to_map/1) |> attach_character_names(names),
       "endingSoon" =>
         ending_soon
         |> Enum.take(6)
         |> Enum.map(&Auction.to_map/1)
         |> attach_character_names(names)
     }}
  end

  @doc "Cross-character discovery feed with familiar sort options."
  def discover_auctions(opts \\ []) do
    names = character_name_index()

    auctions =
      store().list_all_auctions(normalize_discover_opts(opts))
      |> Enum.map(&Auction.to_map/1)
      |> attach_character_names(names)

    {:ok, auctions}
  end

  @doc "Returns a single listing with character context for detail pages."
  def get_listing(character_id, auction_id) do
    with {:ok, character} <- Catalog.load_character(character_id),
         {:ok, auction} <- fetch_auction(character_id, auction_id) do
      {:ok,
       %{
         "listing" => Auction.to_map(auction),
         "character" => %{
           "id" => character.id,
           "name" => character.name,
           "category" => character.category
         }
       }}
    else
      {:error, :character_not_found} -> {:error, :character_not_found}
      {:error, :not_found} -> {:error, :not_found}
      error -> error
    end
  end

  @doc "Recent completed sales across all character collections."
  def recent_sales(limit \\ 12) when is_integer(limit) and limit > 0 do
    names = character_name_index()

    {:ok,
     store().list_recent_sales(limit)
     |> Enum.map(&Auction.to_map/1)
     |> attach_character_names(names)}
  end

  @doc "Returns a character hub and its active auctions."
  def get_character_marketplace(character_id) when is_binary(character_id) do
    with {:ok, character} <- Catalog.load_character(character_id),
         hub <- load_character_hub(character),
         auctions <- store().list_auctions(character_id, status: :active) do
      {:ok,
       %{
         "hub" => CharacterHub.to_map(hub),
         "character" => %{
           "id" => character.id,
           "name" => character.name,
           "category" => character.category,
           "portraitUrl" => Catalog.portrait_url(character)
         },
         "auctions" => Enum.map(auctions, &Auction.to_map/1)
       }}
    else
      {:error, :character_not_found} -> {:error, :character_not_found}
      error -> error
    end
  end

  @doc """
  Returns a single browse card for a character collection (used for live grid patches).
  """
  def browse_character_card(character_id) when is_binary(character_id) do
    with {:ok, character} <- Catalog.load_character(character_id) do
      hub = load_character_hub(character)
      active = store().list_auctions(character_id, status: :active)
      {:ok, CharacterHub.browse_map(character, hub, hub_stats(active))}
    else
      {:error, :character_not_found} -> {:error, :character_not_found}
      error -> error
    end
  end

  @doc "Lists active auctions for a character, optionally filtered by status or seller."
  def list_auctions(character_id, opts \\ []) when is_binary(character_id) do
    {:ok,
     store().list_auctions(character_id, normalize_list_opts(opts))
     |> Enum.map(&Auction.to_map/1)}
  end

  @doc "Persisted sale snapshots for a character — floor and hammer price over time."
  def character_price_history(character_id, limit \\ 30)
      when is_binary(character_id) and is_integer(limit) and limit > 0 do
    {:ok, PriceHistory.list_for_character(character_id, limit)}
  end

  @doc "Recent completed sales for a single character collection."
  def list_character_sales(character_id, limit \\ 8) when is_binary(character_id) and is_integer(limit) do
    sales =
      character_id
      |> store().list_auctions(status: :sold)
      |> Enum.sort_by(& &1.sold_at, {:desc, DateTime})
      |> Enum.take(limit)
      |> Enum.map(&Auction.to_map/1)

    {:ok, sales}
  end

  @doc "Lists active auctions a user is selling across all characters."
  def list_seller_auctions(seller_uid) when is_binary(seller_uid) do
    names = character_name_index()

    auctions =
      store().list_all_auctions(seller_uid: seller_uid, status: :active, sort: :ending_soon)
      |> Enum.map(&Auction.to_map/1)
      |> attach_character_names(names)

    {:ok, auctions}
  end

  @doc "Lists active auctions where the user is the current high bidder."
  def list_bidder_auctions(bidder_uid) when is_binary(bidder_uid) do
    names = character_name_index()

    auctions =
      store().list_all_auctions(bidder_uid: bidder_uid, status: :active, sort: :ending_soon)
      |> Enum.map(&Auction.to_map/1)
      |> attach_character_names(names)

    {:ok, auctions}
  end

  @doc "Completed auctions the user won — eBay-style purchase history."
  def list_buyer_purchases(buyer_uid, limit \\ 20)
      when is_binary(buyer_uid) and is_integer(limit) and limit > 0 do
    names = character_name_index()

    purchases =
      store().list_all_auctions(buyer_uid: buyer_uid, status: :sold, sort: :newest)
      |> Enum.take(limit)
      |> Enum.map(&Auction.to_map/1)
      |> attach_character_names(names)

    {:ok, purchases}
  end

  @doc "Collected avatars in the user's inventory, annotated with marketplace listing state."
  def list_collection(owner_uid) when is_binary(owner_uid) do
    items = owner_uid |> Registry.list_inventory() |> annotate_collection_entries()
    {:ok, items}
  end

  @doc "Inventory counts for My avatars summary chips."
  def collection_summary(owner_uid) when is_binary(owner_uid) do
    with {:ok, items} <- list_collection(owner_uid) do
      listed = Enum.count(items, &(&1["listingStatus"] == "listed"))
      generating = Enum.count(items, &(&1["listingStatus"] == "generating"))
      ready = length(items) - listed - generating

      {:ok,
       %{
         "total" => length(items),
         "ready" => ready,
         "owned" => ready,
         "listed" => listed,
         "generating" => generating,
         "summaryLabel" =>
           Presenter.inventory_summary_label(length(items), listed, generating)
       }}
    end
  end

  @doc "Completed auctions the user sold — seller sales history."
  def list_seller_sales(seller_uid, limit \\ 20)
      when is_binary(seller_uid) and is_integer(limit) and limit > 0 do
    names = character_name_index()

    sales =
      store().list_all_auctions(seller_uid: seller_uid, status: :sold, sort: :newest)
      |> Enum.take(limit)
      |> Enum.map(&Auction.to_map/1)
      |> attach_character_names(names)

    {:ok, sales}
  end

  @doc "Avatars the user owns that can be listed (collected, not already on market)."
  def list_sellable_collectibles(owner_uid) when is_binary(owner_uid) do
    sellable =
      owner_uid
      |> Registry.list_collected()
      |> Enum.filter(fn entry ->
        entry.status == :collected and is_binary(entry.image_url) and entry.image_url != "" and
          store().find_active_auction_by_collectible(entry.collectible_id) == :error
      end)
      |> Enum.map(&sellable_map/1)

    {:ok, sellable}
  end

  @doc "Settles all auctions that have passed their end time."
  def settle_due_auctions do
    due =
      store().list_all_auctions(status: :active)
      |> Enum.reject(&Auction.active?/1)

    results =
      Enum.map(due, fn %Auction{character_id: character_id, id: auction_id} ->
        {auction_id, settle_auction(character_id, auction_id)}
      end)

    settled = Enum.count(results, fn {_, {:ok, %{"status" => status}}} -> status in ["sold", "expired"] end)
    {:ok, %{settled: settled, results: results}}
  end

  @doc "Creates an auction for an owned collectible avatar."
  def create_auction(seller_uid, attrs) when is_binary(seller_uid) and is_map(attrs) do
    with {:ok, collectible_id} <- fetch_collectible_id(attrs),
         {:ok, entry} <- owned_collectible(seller_uid, collectible_id),
         :ok <- ensure_not_listed(collectible_id),
         {:ok, character} <- Catalog.load_character(entry.character_id),
         {:ok, auction} <- build_auction(seller_uid, entry, character, attrs),
         :ok <- store().create_auction(auction),
         :ok <- refresh_character_hub(entry.character_id) do
      map = Auction.to_map(auction)
      Broadcasts.listing_created(map)
      {:ok, map}
    end
  end

  @doc "Places a bid on an active auction."
  def place_bid(bidder_uid, character_id, auction_id, amount)
      when is_binary(bidder_uid) and is_binary(character_id) and is_binary(auction_id) and
             is_integer(amount) do
    with :ok <- RateLimiter.allow(bidder_uid, :bid),
         {:ok, auction} <- fetch_auction(character_id, auction_id),
         :ok <- ensure_active(auction),
         :ok <- ensure_not_seller(auction, bidder_uid),
         :ok <- ensure_valid_bid(auction, amount),
         :ok <- ensure_sufficient_credits(bidder_uid, amount),
         :ok <- escrow_bid(bidder_uid, amount, auction),
         {:ok, updated} <-
           store().update_auction(character_id, auction_id, %{
             current_bid: amount,
             highest_bidder_uid: bidder_uid,
             bid_count: auction.bid_count + 1
           }) do
      map = Auction.to_map(updated)
      Broadcasts.bid_placed(map, previous_bidder_uid: auction.highest_bidder_uid, previous_bid: auction.current_bid)
      {:ok, map}
    end
  end

  @doc "Cancels an auction. Only the seller may cancel before any bids are placed."
  def cancel_auction(seller_uid, character_id, auction_id)
      when is_binary(seller_uid) and is_binary(character_id) and is_binary(auction_id) do
    with {:ok, auction} <- fetch_auction(character_id, auction_id),
         :ok <- ensure_seller(auction, seller_uid),
         :ok <- ensure_no_bids(auction),
         :ok <- ensure_active(auction),
         {:ok, updated} <-
           store().update_auction(character_id, auction_id, %{status: :cancelled}),
         :ok <- refresh_character_hub(character_id) do
      map = Auction.to_map(updated)
      Broadcasts.cancelled(map)
      {:ok, map}
    end
  end

  @doc "Settles an ended auction, transferring credits and collectible ownership."
  def settle_auction(character_id, auction_id)
      when is_binary(character_id) and is_binary(auction_id) do
    with {:ok, auction} <- fetch_auction(character_id, auction_id),
         :ok <- ensure_settleable(auction),
         {:ok, buyer_uid} <- winning_bidder(auction),
         :ok <- transfer_sale_credits(buyer_uid, auction.seller_uid, auction.current_bid, auction.id),
         :ok <- Registry.transfer_ownership(auction.collectible_id, auction.seller_uid, buyer_uid),
         now <- DateTime.utc_now(),
         {:ok, updated} <-
           store().update_auction(character_id, auction_id, %{
             status: :sold,
             buyer_uid: buyer_uid,
             sold_at: now
           }),
         :ok <- refresh_character_hub(character_id, sold: true),
         :ok <- record_price_history_sale(character_id, updated) do
      map = Auction.to_map(updated)
      Broadcasts.settled(map)
      {:ok, map}
    else
      {:ok, :no_bids} ->
        with {:ok, updated} <-
               store().update_auction(character_id, auction_id, %{status: :expired}),
             :ok <- refresh_character_hub(character_id) do
          map = Auction.to_map(updated)
          Broadcasts.settled(map)
          {:ok, map}
        end

      error ->
        error
    end
  end

  @doc "Whether the user saved a listing for later."
  def saved_listing?(uid, character_id, auction_id),
    do: SavedListings.saved?(uid, character_id, auction_id)

  @doc "Bookmarks or removes a listing from the user's saved list."
  def toggle_saved_listing(uid, character_id, auction_id) do
    SavedListings.toggle(uid, character_id, auction_id)
  end

  @doc "Active listings the user bookmarked, sorted with ending-soon first."
  def list_saved_auctions(uid) when is_binary(uid) do
    listings =
      uid
      |> SavedListings.list()
      |> Enum.flat_map(&fetch_saved_listing/1)
      |> Enum.sort_by(
        fn listing ->
          {if(listing["endingSoon"], do: 0, else: 1), listing["endsAt"] || ""}
        end,
        :asc
      )

    {:ok, listings}
  end

  @doc false
  def reset do
    SavedListings.reset()
    PriceHistory.reset()
    RateLimiter.reset()
    store().reset()
  end

  defp record_price_history_sale(character_id, %Auction{} = auction) do
    floor_price =
      case store().get_character_hub(character_id) do
        {:ok, hub} -> hub.floor_price
        _ -> nil
      end

    PriceHistory.record_sale(%{
      character_id: character_id,
      auction_id: auction.id,
      sale_price: auction.current_bid,
      floor_price: floor_price,
      title: auction.title,
      sold_at: auction.sold_at || DateTime.utc_now()
    })
  end

  defp fetch_saved_listing(key) when is_binary(key) do
    case String.split(key, ":", parts: 2) do
      [character_id, auction_id] ->
        case get_listing(character_id, auction_id) do
          {:ok, %{"listing" => %{"status" => "active"} = listing}} -> [listing]
          _ -> []
        end

      _ ->
        []
    end
  end

  defp store, do: Store.impl()

  defp fetch_collectible_id(attrs) do
    case Map.get(attrs, "collectibleId") || Map.get(attrs, "collectible_id") do
      id when is_binary(id) and id != "" -> {:ok, id}
      _ -> {:error, :missing_collectible_id}
    end
  end

  defp owned_collectible(seller_uid, collectible_id) do
    case Registry.get_collectible(collectible_id) do
      %{owner_uid: ^seller_uid, status: :collected, image_url: url} = entry
      when is_binary(url) and url != "" ->
        {:ok, entry}

      %{owner_uid: ^seller_uid, status: :collected} ->
        {:error, :missing_avatar_image}

      %{owner_uid: ^seller_uid} ->
        {:error, :collectible_not_collected}

      %{owner_uid: _} ->
        {:error, :not_owner}

      nil ->
        {:error, :collectible_not_found}
    end
  end

  defp ensure_not_listed(collectible_id) do
    case store().find_active_auction_by_collectible(collectible_id) do
      {:ok, _} -> {:error, :already_listed}
      :error -> :ok
    end
  end

  defp build_auction(seller_uid, entry, character, attrs) do
    now = DateTime.utc_now()

    start_price =
      case Map.get(attrs, "startPrice") || Map.get(attrs, "start_price") do
        price when is_integer(price) and price > 0 -> price
        price when is_binary(price) ->
          case Integer.parse(price) do
            {parsed, ""} when parsed > 0 -> parsed
            _ -> nil
          end

        _ ->
          nil
      end

    duration_seconds =
      case Map.get(attrs, "durationSeconds") || Map.get(attrs, "duration_seconds") do
        seconds when is_integer(seconds) and seconds > 0 -> seconds
        _ -> Auction.default_duration_seconds()
      end

    ends_at =
      case Map.get(attrs, "endsAt") || Map.get(attrs, "ends_at") do
        value when is_binary(value) ->
          case DateTime.from_iso8601(value) do
            {:ok, dt, _} -> dt
            _ -> DateTime.add(now, duration_seconds, :second)
          end

        _ ->
          DateTime.add(now, duration_seconds, :second)
      end

    title =
      Map.get(attrs, "title") ||
        "#{entry.character_name || character.name} — #{entry.variation_name}"

    if is_integer(start_price) do
      {:ok,
       %Auction{
         id: unique_auction_id(),
         character_id: entry.character_id,
         variation_id: entry.variation_id,
         collectible_id: entry.collectible_id,
         seller_uid: seller_uid,
         image_url: entry.image_url,
         title: title,
         description: Map.get(attrs, "description"),
         status: :active,
         start_price: start_price,
         current_bid: 0,
         highest_bidder_uid: nil,
         bid_count: 0,
         starts_at: now,
         ends_at: ends_at,
         sold_at: nil,
         buyer_uid: nil,
         created_at: now,
         updated_at: now
       }}
    else
      {:error, :invalid_start_price}
    end
  end

  defp fetch_auction(character_id, auction_id) do
    case store().get_auction(character_id, auction_id) do
      {:ok, auction} -> {:ok, auction}
      :error -> {:error, :not_found}
    end
  end

  defp ensure_active(auction) do
    if Auction.active?(auction), do: :ok, else: {:error, :auction_not_active}
  end

  defp ensure_settleable(auction) do
    cond do
      auction.status != :active -> {:error, :auction_not_active}
      DateTime.compare(DateTime.utc_now(), auction.ends_at) == :lt -> {:error, :auction_still_active}
      true -> :ok
    end
  end

  defp ensure_seller(auction, uid) do
    if auction.seller_uid == uid, do: :ok, else: {:error, :forbidden}
  end

  defp ensure_not_seller(auction, uid) do
    if auction.seller_uid == uid, do: {:error, :cannot_bid_on_own_auction}, else: :ok
  end

  defp ensure_no_bids(%Auction{bid_count: 0}), do: :ok
  defp ensure_no_bids(_), do: {:error, :auction_has_bids}

  defp ensure_valid_bid(auction, amount) do
    if amount >= Auction.minimum_bid(auction), do: :ok, else: {:error, :bid_too_low}
  end

  defp ensure_sufficient_credits(uid, amount) do
    account = Accounts.user(uid)

    if Ledger.balance(account) >= amount do
      :ok
    else
      {:error, :insufficient_credits}
    end
  end

  defp winning_bidder(%Auction{bid_count: 0}), do: {:ok, :no_bids}
  defp winning_bidder(%Auction{highest_bidder_uid: uid}) when is_binary(uid), do: {:ok, uid}
  defp winning_bidder(_), do: {:error, :invalid_auction_state}

  defp escrow_bid(bidder_uid, amount, %Auction{} = auction) do
    previous_uid = auction.highest_bidder_uid
    previous_bid = auction.current_bid
    bid_seq = auction.bid_count + 1
    tx_id = "marketplace_bid:#{auction.id}:#{bid_seq}"
    revenue_delta = amount - previous_bid

    postings =
      [%{account: Accounts.user(bidder_uid), amount: -amount}]
      |> maybe_refund_previous_bidder(previous_uid, previous_bid)
      |> Kernel.++([%{account: Accounts.revenue(), amount: revenue_delta}])

    metadata = %{
      uid: bidder_uid,
      auction_id: auction.id,
      amount: amount,
      previous_bidder_uid: previous_uid,
      previous_bid: previous_bid
    }

    case Ledger.record(tx_id, "marketplace_bid", postings, metadata) do
      {:ok, _} -> :ok
      {:error, :duplicate_tx_id} -> :ok
      {:error, reason} -> {:error, reason}
    end
  end

  defp maybe_refund_previous_bidder(postings, uid, amount)
       when is_binary(uid) and uid != "" and is_integer(amount) and amount > 0 do
    postings ++ [%{account: Accounts.user(uid), amount: amount}]
  end

  defp maybe_refund_previous_bidder(postings, _, _), do: postings

  defp transfer_sale_credits(buyer_uid, seller_uid, amount, auction_id) do
    seller = Accounts.user(seller_uid)
    tx_id = "marketplace_sale:#{auction_id}"

    postings = [
      %{account: Accounts.revenue(), amount: -amount},
      %{account: seller, amount: amount}
    ]

    metadata = %{
      uid: buyer_uid,
      seller_uid: seller_uid,
      amount: amount,
      auction_id: auction_id
    }

    case Ledger.record(tx_id, "marketplace_sale", postings, metadata) do
      {:ok, _} -> :ok
      {:error, :duplicate_tx_id} -> :ok
      {:error, reason} -> {:error, reason}
    end
  end

  defp annotate_collection_entries(entries) when is_list(entries) do
    Enum.map(entries, fn entry ->
      base = %{
        "collectibleId" => entry.collectible_id,
        "characterId" => entry.character_id,
        "variationId" => entry.variation_id,
        "displayName" => entry.display_name,
        "characterName" => entry.character_name,
        "variationName" => entry.variation_name,
        "imageUrl" => entry.image_url,
        "batchId" => entry.batch_id,
        "collectedAt" => datetime_to_iso(entry.collected_at)
      }

      cond do
        entry.status == :pending ->
          base
          |> Map.put("listingStatus", "generating")
          |> Map.put("listingStatusLabel", Presenter.inventory_listing_status_label("generating"))
          |> Map.put("actionLabel", Presenter.inventory_action_label("generating"))
          |> maybe_put_batch_path(entry.batch_id)

        true ->
          annotate_collected_entry(base, entry)
      end
    end)
  end

  defp annotate_collected_entry(base, entry) do
    case store().find_active_auction_by_collectible(entry.collectible_id) do
        {:ok, %Auction{id: auction_id, character_id: character_id}} ->
          base
          |> Map.put("listingStatus", "listed")
          |> Map.put("listingStatusLabel", Presenter.inventory_listing_status_label("listed"))
          |> Map.put("actionLabel", Presenter.inventory_action_label("listed"))
          |> Map.put("auctionId", auction_id)
          |> Map.put(
            "listingPath",
            "/marketplace/characters/#{character_id}/listings/#{auction_id}"
          )

        :error ->
          base
          |> Map.put("listingStatus", "owned")
          |> Map.put("listingStatusLabel", Presenter.inventory_listing_status_label("owned"))
          |> Map.put("actionLabel", Presenter.inventory_action_label("owned"))
      end
  end

  defp maybe_put_batch_path(base, batch_id) when is_binary(batch_id) do
    Map.put(base, "batchPath", "/batches/#{batch_id}")
  end

  defp maybe_put_batch_path(base, _), do: base

  defp datetime_to_iso(%DateTime{} = dt), do: DateTime.to_iso8601(dt)
  defp datetime_to_iso(_), do: nil

  defp load_character_hub(character) do
    case store().get_character_hub(character.id) do
      {:ok, hub} ->
        hub

      :error ->
        hub = hub_for_character(character)
        :ok = store().upsert_character_hub(hub)
        hub
    end
  end

  defp hub_for_character(character) do
    %CharacterHub{
      character_id: character.id,
      name: character.name,
      category: character.category,
      active_auctions: 0,
      total_sold: 0,
      floor_price: nil,
      preview_image_url: nil,
      updated_at: DateTime.utc_now()
    }
  end

  defp refresh_character_hub(character_id, opts \\ []) do
    with {:ok, character} <- Catalog.load_character(character_id) do
      active = store().list_auctions(character_id, status: :active)
      stats = hub_stats(active)

      hub =
        case store().get_character_hub(character_id) do
          {:ok, existing} ->
            %{existing |
              active_auctions: length(active),
              floor_price: stats[:floor_price],
              preview_image_url: stats[:preview_image_url],
              updated_at: DateTime.utc_now()
            }

          :error ->
            hub = hub_for_character(character)

            %{hub |
              active_auctions: length(active),
              floor_price: stats[:floor_price],
              preview_image_url: stats[:preview_image_url]
            }
        end

      hub =
        if Keyword.get(opts, :sold) do
          %{hub | total_sold: (hub.total_sold || 0) + 1}
        else
          hub
        end

      store().upsert_character_hub(hub)
    else
      _ -> :ok
    end
  end

  defp hub_stats(active_auctions) when is_list(active_auctions) do
    floor =
      active_auctions
      |> Enum.map(&auction_price/1)
      |> case do
        [] -> nil
        prices -> Enum.min(prices)
      end

    preview =
      active_auctions
      |> Enum.sort_by(& &1.ends_at, DateTime)
      |> List.first()
      |> case do
        %Auction{image_url: url} when is_binary(url) -> url
        _ -> nil
      end

    ending_soon_count =
      active_auctions
      |> Enum.count(&ending_soon_auction?/1)

    [floor_price: floor, preview_image_url: preview, ending_soon_count: ending_soon_count]
  end

  defp ending_soon_auction?(%Auction{} = auction) do
    auction
    |> Auction.to_map()
    |> Presenter.enrich_auction_map()
    |> Presenter.ending_soon?()
  end

  defp sellable_map(entry) do
    %{
      "collectibleId" => entry.collectible_id,
      "characterId" => entry.character_id,
      "variationId" => entry.variation_id,
      "title" => entry.display_name || entry.character_name,
      "characterName" => entry.character_name,
      "variationName" => entry.variation_name,
      "imageUrl" => entry.image_url
    }
  end

  defp character_name_index do
    case Catalog.load_index() do
      {:ok, index} -> Map.new(index.characters, &{&1.id, &1.name})
      _ -> %{}
    end
  end

  defp attach_character_names(listings, names) when is_list(listings) do
    Enum.map(listings, fn listing ->
      Map.put(listing, "characterName", Map.get(names, listing["characterId"]))
    end)
  end

  defp maybe_filter_category(characters, nil), do: characters
  defp maybe_filter_category(characters, ""), do: characters

  defp maybe_filter_category(characters, category) when is_binary(category) do
    Enum.filter(characters, &(&1.category == category))
  end

  defp normalize_list_opts(opts) when is_list(opts) do
    Keyword.update(opts, :sort, :ending_soon, &parse_sort/1)
  end

  defp normalize_discover_opts(opts) when is_list(opts) do
    opts |> Keyword.put_new(:status, :active) |> normalize_list_opts()
  end

  defp parse_sort(sort) when sort in [:ending_soon, :newest, :price_asc, :price_desc], do: sort

  defp parse_sort(sort) when is_binary(sort) do
    case sort do
      "ending_soon" -> :ending_soon
      "newest" -> :newest
      "price_asc" -> :price_asc
      "price_desc" -> :price_desc
      _ -> :ending_soon
    end
  end

  defp parse_sort(_), do: :ending_soon

  defp auction_price(%Auction{current_bid: 0, start_price: start}), do: start
  defp auction_price(%Auction{current_bid: bid}), do: bid

  defp unique_auction_id do
    "auc_#{Base.encode16(:crypto.strong_rand_bytes(8), case: :lower)}"
  end
end
