defmodule AvatarBackendWeb.MarketplaceLive do
  @moduledoc """
  Familiar marketplace navigation: browse collections, ending soon, my activity, sell.

  Mirrors patterns from OpenSea (collection browse), eBay (ending soon / my bids),
  and game item markets (sell from inventory).
  """
  use AvatarBackendWeb, :live_view

  alias AvatarBackend.Credits
  alias AvatarBackend.Gacha
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.Presenter
  alias AvatarBackendWeb.{GachaComponents, GachaLiveSync, MarketplaceComponents, MarketplaceLiveSync}

  @sort_options [
    {"Closing soon", "ending_soon"},
    {"Price: low to high", "price_asc"},
    {"Price: high to low", "price_desc"},
    {"Newest listed", "newest"}
  ]

  @browse_sort_options [
    {"Most listings", "listings_desc"},
    {"Name A–Z", "name_asc"},
    {"Lowest price", "price_asc"}
  ]

  @sales_sort_options [
    {"Newest first", "newest"},
    {"Price: high to low", "price_desc"},
    {"Price: low to high", "price_asc"}
  ]

  @listing_refresh_ms 30_000
  @listing_refresh_urgent_ms 15_000
  @listing_refresh_idle_ms 60_000
  @listing_refresh_urgent_idle_ms 30_000
  @collection_refresh_ms 45_000
  @collection_refresh_idle_ms 90_000
  @activity_refresh_ms 60_000
  @activity_refresh_idle_ms 120_000
  @ending_soon_refresh_ms 45_000
  @ending_soon_refresh_idle_ms 90_000
  @index_refresh_ms 90_000
  @index_refresh_idle_ms 180_000
  @recent_sales_refresh_ms 60_000
  @live_sync_grace_ms 120_000
  @poll_pause_retry_ms 5_000

  @impl true
  def mount(_params, _session, socket) do
    ending_soon_count =
      case Marketplace.overview() do
        {:ok, %{"endingSoonCount" => count}} -> count
        _ -> 0
      end

    {:ok,
     socket
     |> GachaLiveSync.subscribe()
     |> assign(:nav_active, :marketplace)
     |> assign(:page_title, "Marketplace")
     |> assign(:sort, "ending_soon")
     |> assign(:category_filter, "")
     |> assign(:bid_amount, nil)
     |> assign(:sell_price, nil)
     |> assign(:sell_collectible_id, nil)
     |> assign(:page_loading, false)
     |> assign(:character, nil)
     |> assign(:listings, [])
     |> assign(:recent_sales, [])
     |> assign(:collection_tab, :for_sale)
     |> assign(:listing_filter, "all")
     |> assign(:search_query, "")
     |> assign(:activity_tab, :selling)
     |> assign(:my_saved, [])
     |> assign(:my_purchases, [])
     |> assign(:my_sales, [])
     |> assign(:inventory_summary, nil)
     |> assign(:listing_saved, false)
     |> assign(:related_listings, [])
     |> assign(:explore_characters, [])
     |> assign(:browse_view, "all")
     |> assign(:browse_sort, "listings_desc")
     |> assign(:character_floors, %{})
     |> assign(:price_history, [])
     |> assign(:ending_soon_count, ending_soon_count)
     |> assign(:winning_count, 0)
     |> assign(:last_live_sync_at, nil)
     |> assign(:poll_paused, false)}
  end

  @impl true
  def handle_params(params, _uri, socket) do
    socket =
      socket
      |> assign(:category_filter, params["category"] || "")
      |> assign(:sort, params["sort"] || default_sort(socket.assigns.live_action))
      |> assign(:sort_options, @sort_options)
      |> assign(:collection_tab, parse_collection_tab(params["tab"]))
      |> assign(:listing_filter, params["filter"] || "all")
      |> assign(:search_query, params["q"] || "")
      |> assign(:browse_view, params["view"] || "all")
      |> assign(:browse_sort, params["browse_sort"] || "listings_desc")
      |> assign(:browse_sort_options, @browse_sort_options)
      |> assign(:sales_sort_options, @sales_sort_options)
      |> assign(:activity_tab, parse_activity_tab(params["tab"]))
      |> assign(:credits, user_credits(socket))
      |> assign(:ending_soon_count, ending_soon_count(socket))
      |> assign_winning_count()

    action = socket.assigns.live_action

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :character do
        send(self(), {:load_character_page, params})

        socket
        |> assign(:page_loading, true)
        |> assign(:character, nil)
        |> assign(:listings, [])
      else
        socket
        |> apply_action(action, params)
        |> assign(:page_loading, false)
      end

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :ending_soon do
        MarketplaceLiveSync.subscribe_ending_soon_feed(socket)
      else
        socket
      end

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :listing do
        socket =
          if socket.assigns[:listing] do
            auction_id = get_in(socket.assigns, [:listing, "listing", "id"])
            character_id = get_in(socket.assigns, [:listing, "character", "id"])

            socket
            |> MarketplaceLiveSync.subscribe_listing(auction_id)
            |> then(fn sock ->
              if is_binary(character_id) do
                MarketplaceLiveSync.subscribe_character(sock, character_id)
              else
                sock
              end
            end)
          else
            socket
          end

        if is_binary(socket.assigns.user_id) do
          MarketplaceLiveSync.subscribe_user(socket, socket.assigns.user_id)
        else
          socket
        end
      else
        socket
      end

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :my and is_binary(socket.assigns.user_id) do
        my_listings = (socket.assigns[:my_bidding] || []) ++ (socket.assigns[:my_selling] || [])

        socket
        |> MarketplaceLiveSync.subscribe_user(socket.assigns.user_id)
        |> MarketplaceLiveSync.subscribe_listings(my_listings)
      else
        socket
      end

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :sell and is_binary(socket.assigns.user_id) do
        MarketplaceLiveSync.subscribe_user(socket, socket.assigns.user_id)
      else
        socket
      end

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :index do
        socket = MarketplaceLiveSync.subscribe_ending_soon_feed(socket)

        if is_binary(socket.assigns.user_id) do
          MarketplaceLiveSync.subscribe_user(socket, socket.assigns.user_id)
        else
          socket
        end
      else
        socket
      end

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :listing do
        Process.send_after(self(), :refresh_listing, @listing_refresh_ms)
        socket
      else
        socket
      end

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :my do
        Process.send_after(self(), :refresh_activity, @activity_refresh_ms)
        socket
      else
        socket
      end

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :character and not socket.assigns.page_loading do
        Process.send_after(self(), :refresh_collection, @collection_refresh_ms)
        socket
      else
        socket
      end

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :ending_soon do
        Process.send_after(self(), :refresh_ending_soon, @ending_soon_refresh_ms)
        socket
      else
        socket
      end

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :index do
        Process.send_after(self(), :refresh_index, @index_refresh_ms)
        socket
      else
        socket
      end

    socket =
      if Phoenix.LiveView.connected?(socket) and action == :recent_sales do
        Process.send_after(self(), :refresh_recent_sales, @recent_sales_refresh_ms)
        socket
      else
        socket
      end

    {:noreply, socket}
  end

  defp apply_action(socket, :index, _params) do
    with {:ok, overview} <- Marketplace.overview(),
         {:ok, characters} <- Marketplace.browse_characters(category: socket.assigns.category_filter) do
      socket
      |> assign(:page_title, "Marketplace")
      |> assign(:rotation_banner, load_rotation_banner())
      |> assign(:overview, overview)
      |> assign(:characters, characters)
      |> assign(:listings, [])
      |> assign(:character, nil)
      |> assign(:listing, nil)
      |> assign(:my_selling, [])
      |> assign(:my_bidding, [])
      |> assign(:sellable, [])
      |> assign(:credits, user_credits(socket))
      |> assign(:ending_soon_count, overview["endingSoonCount"])
      |> assign_inventory_summary()
    else
      _ -> socket |> put_flash(:error, "Marketplace is temporarily unavailable")
    end
  end

  defp apply_action(socket, :ending_soon, _params) do
    with {:ok, listings} <-
           Marketplace.discover_auctions(ending_soon: true, sort: socket.assigns.sort),
         {:ok, overview} <- Marketplace.overview() do
      socket
      |> assign(:page_title, "Closing soon")
      |> assign(:listings, listings)
      |> assign(:characters, [])
      |> assign(:character, nil)
      |> assign(:listing, nil)
      |> assign(:overview, nil)
      |> assign(:credits, user_credits(socket))
      |> assign(:ending_soon_count, overview["endingSoonCount"])
    else
      _ -> socket |> put_flash(:error, "Could not load listings")
    end
  end

  defp apply_action(socket, :character, %{"character_id" => character_id}) do
    with {:ok, marketplace} <- Marketplace.get_character_marketplace(character_id),
         {:ok, listings} <-
           Marketplace.list_auctions(character_id,
             status: :active,
             sort: parse_sort(socket.assigns.sort)
           ),
         {:ok, recent_sales} <- Marketplace.list_character_sales(character_id),
         {:ok, price_history} <- Marketplace.character_price_history(character_id, 12),
         {:ok, overview} <- Marketplace.overview(),
         {:ok, all_characters} <- Marketplace.browse_characters() do
      explore =
        all_characters
        |> Enum.reject(&(&1["characterId"] == character_id))
        |> Enum.filter(& &1["hasListings"])
        |> Enum.take(4)

      socket
      |> assign(:page_title, marketplace["character"]["name"])
      |> assign(:character, marketplace)
      |> assign(:listings, listings)
      |> assign(:recent_sales, recent_sales)
      |> assign(:price_history, price_history)
      |> assign(:explore_characters, explore)
      |> assign(:characters, [])
      |> assign(:listing, nil)
      |> assign(:overview, nil)
      |> assign(:credits, user_credits(socket))
      |> assign(:ending_soon_count, overview["endingSoonCount"])
    else
      {:error, :character_not_found} ->
        socket
        |> put_flash(:error, "Character collection not found")
        |> push_navigate(to: ~p"/marketplace")

      _ ->
        socket |> put_flash(:error, "Could not load collection")
    end
  end

  defp apply_action(socket, :recent_sales, _params) do
    with {:ok, sales} <- Marketplace.recent_sales(24),
         {:ok, overview} <- Marketplace.overview() do
      socket
      |> assign(:page_title, "Recent sales")
      |> assign(:listings, sort_sales(sales, socket.assigns.sort))
      |> assign(:characters, [])
      |> assign(:character, nil)
      |> assign(:listing, nil)
      |> assign(:overview, nil)
      |> assign(:credits, user_credits(socket))
      |> assign(:ending_soon_count, overview["endingSoonCount"])
    else
      _ -> socket |> put_flash(:error, "Could not load recent sales")
    end
  end

  defp apply_action(socket, :listing, %{"character_id" => character_id, "auction_id" => auction_id}) do
    with {:ok, payload} <- Marketplace.get_listing(character_id, auction_id),
         {:ok, all_listings} <-
           Marketplace.list_auctions(character_id, status: :active, sort: :ending_soon),
         {:ok, overview} <- Marketplace.overview() do
      listing = payload["listing"]

      related =
        all_listings
        |> Enum.reject(&(&1["id"] == auction_id))
        |> Enum.take(4)

      socket
      |> assign(:page_title, listing["title"] || "Listing")
      |> assign(:listing, payload)
      |> assign(:related_listings, related)
      |> assign(:characters, [])
      |> assign(:character, nil)
      |> assign(:listings, [])
      |> assign(:overview, nil)
      |> assign(:bid_amount, listing["minimumBid"])
      |> assign(:credits, user_credits(socket))
      |> assign(:ending_soon_count, overview["endingSoonCount"])
      |> assign(:listing_saved, listing_saved?(socket, character_id, auction_id))
    else
      {:error, :not_found} ->
        socket
        |> put_flash(:error, "Listing not found")
        |> push_navigate(to: ~p"/marketplace")

      _ ->
        socket |> put_flash(:error, "Could not load listing")
    end
  end

  defp apply_action(socket, :my, _params) do
    require_auth(socket, fn socket ->
      uid = socket.assigns.user_id

      with {:ok, selling} <- Marketplace.list_seller_auctions(uid),
           {:ok, bidding} <- Marketplace.list_bidder_auctions(uid),
           {:ok, saved} <- Marketplace.list_saved_auctions(uid),
           {:ok, purchases} <- Marketplace.list_buyer_purchases(uid),
           {:ok, sales} <- Marketplace.list_seller_sales(uid),
           {:ok, overview} <- Marketplace.overview() do
        socket
        |> assign(:page_title, "My activity")
        |> assign(:my_selling, selling)
        |> assign(:my_bidding, bidding)
        |> assign(:my_saved, saved)
        |> assign(:my_purchases, purchases)
        |> assign(:my_sales, sales)
        |> assign(:characters, [])
        |> assign(:listings, [])
        |> assign(:character, nil)
        |> assign(:listing, nil)
        |> assign(:overview, nil)
        |> assign(:credits, user_credits(socket))
        |> assign(:ending_soon_count, overview["endingSoonCount"])
      else
        _ -> socket |> put_flash(:error, "Could not load your activity")
      end
    end)
  end

  defp apply_action(socket, :sell, params) do
    require_auth(socket, fn socket ->
      with {:ok, sellable} <- Marketplace.list_sellable_collectibles(socket.assigns.user_id),
           {:ok, characters} <- Marketplace.browse_characters() do
        preferred_id = params["item"]

        first =
          cond do
            is_binary(preferred_id) and preferred_id != "" ->
              Enum.find(sellable, &(&1["collectibleId"] == preferred_id)) || List.first(sellable)

            true ->
              List.first(sellable)
          end

        floors =
          characters
          |> Enum.filter(&is_integer(&1["floorPrice"]))
          |> Map.new(&{&1["characterId"], &1["floorPrice"]})

        socket
        |> assign(:page_title, "Sell an avatar")
        |> assign(:sellable, sellable)
        |> assign(:character_floors, floors)
        |> assign(:sell_collectible_id, first && first["collectibleId"])
        |> assign(:sell_price, 100)
        |> assign(:characters, [])
        |> assign(:listings, [])
        |> assign(:character, nil)
        |> assign(:listing, nil)
        |> assign(:overview, nil)
        |> assign(:credits, user_credits(socket))
      else
        _ -> socket |> put_flash(:error, "Could not load your collection")
      end
    end)
  end

  @impl true
  def render(assigns) do
    assigns =
      assigns
      |> assign(:nav_active, nav_active_tab(assigns.live_action))
      |> assign(:mobile_nav_active, mobile_nav_tab(assigns.live_action))

    ~H"""
    <div class="marketplace" id="marketplace-live" phx-hook="MarketplaceLiveStats">
      <MarketplaceComponents.nav_tabs
        active={@nav_active}
        signed_in={is_binary(@user_id) and @user_id != ""}
        ending_soon_count={@ending_soon_count}
        winning_count={@winning_count || 0}
        inventory_total={get_in(@inventory_summary || %{}, ["total"]) || 0}
      />

      <MarketplaceComponents.guest_banner :if={is_nil(@user_id) or @user_id == ""} />

      <MarketplaceComponents.wallet_bar
        :if={is_binary(@user_id) and @user_id != ""}
        credits={@credits}
        signed_in
        ending_soon_count={@ending_soon_count}
      />

      <%= case @live_action do %>
        <% :index -> %>
          <.render_index {assigns} />
        <% :ending_soon -> %>
          <.render_ending_soon {assigns} />
        <% :recent_sales -> %>
          <.render_recent_sales {assigns} />
        <% :character -> %>
          <.render_character {assigns} />
        <% :listing -> %>
          <.render_listing {assigns} />
        <% :my -> %>
          <.render_my {assigns} />
        <% :sell -> %>
          <.render_sell {assigns} />
      <% end %>

      <MarketplaceComponents.mobile_nav
        active={@mobile_nav_active}
        signed_in={is_binary(@user_id) and @user_id != ""}
        ending_soon_count={@ending_soon_count}
        winning_count={@winning_count || 0}
        inventory_total={get_in(@inventory_summary || %{}, ["total"]) || 0}
      />
    </div>
    """
  end

  defp render_index(assigns) do
    categories =
      assigns.characters
      |> Enum.map(& &1["category"])
      |> Enum.uniq()
      |> Enum.sort()

    visible_characters =
      assigns.characters
      |> filter_characters(assigns.search_query)
      |> filter_browse_view(assigns.browse_view)
      |> sort_characters(assigns.browse_sort)

    {active_collections, all_collections} =
      Enum.split_with(visible_characters, & &1["hasListings"])

    assigns =
      assigns
      |> assign(:categories, categories)
      |> assign(:active_collections, active_collections)
      |> assign(:all_collections, all_collections)
      |> assign(:visible_count, length(visible_characters))
      |> assign(:visible_characters, visible_characters)

    ~H"""
    <header class="marketplace-hero">
      <h1>Avatar Marketplace</h1>
      <p class="lead">
        Browse character collections, place bids, and sell avatars you collected in the Forge.
      </p>
      <div :if={@overview} class="marketplace-stat-cards">
        <MarketplaceComponents.stat_card
          label="Items for sale"
          value={@overview["activeListings"]}
          href={if(@overview["activeListings"] > 0, do: ~p"/marketplace?view=listings", else: nil)}
        />
        <MarketplaceComponents.stat_card
          label="Closing soon"
          value={@overview["endingSoonCount"]}
          href={~p"/marketplace/ending-soon"}
        />
        <MarketplaceComponents.stat_card
          label="Active collections"
          value={@overview["charactersWithListings"]}
          href={~p"/marketplace?view=listings"}
        />
        <MarketplaceComponents.stat_card
          :if={@overview["recentSalesCount"] > 0}
          label="Recent sales"
          value={@overview["recentSalesCount"]}
          href={~p"/marketplace/recent-sales"}
        />
      </div>
    </header>

    <MarketplaceComponents.marketplace_welcome
      :if={@overview && @overview["activeListings"] == 0}
    />

    <MarketplaceComponents.guest_quick_start
      :if={is_nil(@user_id) or @user_id == ""}
      ending_soon_count={@ending_soon_count}
    />

    <MarketplaceComponents.signed_in_getting_started
      :if={is_binary(@user_id) and @user_id != "" and (@inventory_summary == nil or @inventory_summary["total"] == 0)}
      ending_soon_count={@ending_soon_count}
    />

    <MarketplaceComponents.inventory_quick_bar
      :if={@inventory_summary && @inventory_summary["total"] > 0}
      summary_label={@inventory_summary["summaryLabel"]}
      total={@inventory_summary["total"]}
      listed={@inventory_summary["listed"]}
    />

    <MarketplaceComponents.index_section_nav
      show_ending_soon={@overview && @overview["endingSoon"] != []}
      show_browse
      show_sales
    />

    <MarketplaceComponents.how_it_works />

    <MarketplaceComponents.urgency_banner
      :if={@overview && @overview["endingSoonCount"] > 0}
      count={@overview["endingSoonCount"]}
    />

    <MarketplaceComponents.index_refresh_note :if={@overview && @overview["activeListings"] > 0} />

    <MarketplaceComponents.search_bar
      query={@search_query}
      category={@category_filter}
      view={@browse_view}
      browse_sort={@browse_sort}
    />
    <MarketplaceComponents.active_filters
      category={@category_filter}
      query={@search_query}
      view={@browse_view}
      browse_sort={@browse_sort}
    />

    <MarketplaceComponents.browse_shortcuts
      :if={@overview}
      ending_soon_count={@overview["endingSoonCount"]}
      recent_sales_count={@overview["recentSalesCount"]}
    />

    <GachaComponents.marketplace_banner_strip
      :if={@rotation_banner && @user_id}
      banner={@rotation_banner}
    />

    <section :if={@overview && @overview["endingSoon"] != []} id="closing-soon" class="panel marketplace-index-section">
      <div class="marketplace-section-head">
        <h2>Closing soon</h2>
        <a href={~p"/marketplace/ending-soon"} class="marketplace-link">View all {@overview["endingSoonCount"]}</a>
      </div>
      <p class="marketplace-section-lead">These listings end within the next hour.</p>
      <MarketplaceComponents.listing_grid sort="ending_soon">
        <MarketplaceComponents.listing_card
          :for={listing <- @overview["endingSoon"]}
          listing={listing}
          show_collection
          user_id={@user_id}
        />
      </MarketplaceComponents.listing_grid>
    </section>

    <section :if={@active_collections != [] and @browse_view != "listings"} class="panel">
      <div class="marketplace-section-head">
        <h2>Collections with listings</h2>
      </div>
      <p class="marketplace-section-lead">Characters that currently have avatars for sale.</p>
      <div class="marketplace-character-grid">
        <MarketplaceComponents.character_card :for={character <- @active_collections} character={character} />
      </div>
    </section>

    <section :if={@browse_view == "listings" or @all_collections != [] or @active_collections == []} id="browse-collections" class="panel marketplace-index-section">
      <div class="marketplace-collection-toolbar">
        <div>
          <h2>
            {cond do
              @browse_view == "listings" -> "Collections with listings"
              @active_collections == [] -> "Browse collections"
              true -> "All characters"
            end}
          </h2>
        </div>
        <MarketplaceComponents.browse_sort_select
          options={@browse_sort_options}
          value={@browse_sort}
          event="browse_sort"
        />
      </div>
      <MarketplaceComponents.browse_view_filter
        active={@browse_view}
        category={@category_filter}
        query={@search_query}
        browse_sort={@browse_sort}
      />
      <MarketplaceComponents.category_filter categories={@categories} active={@category_filter} />
      <p :if={@search_query != "" and @visible_count == 0} class="marketplace-toolbar-count">
        No collections match “{@search_query}”
      </p>
      <p :if={@search_query != "" and @visible_count > 0} class="marketplace-toolbar-count">
        {length(@visible_characters)} {if length(@visible_characters) == 1, do: "collection", else: "collections"} matching “{@search_query}”
      </p>
      <div class="marketplace-character-grid">
        <MarketplaceComponents.character_card
          :for={character <- if(@browse_view == "listings", do: @active_collections, else: @all_collections)}
          character={character}
        />
      </div>
      <MarketplaceComponents.empty_browse
        :if={@visible_count == 0}
        category={@category_filter}
        query={@search_query}
        ending_soon_count={@ending_soon_count}
      />
    </section>

    <section :if={@overview && @overview["recentSales"] != []} id="recent-sales" class="panel marketplace-index-section">
      <div class="marketplace-section-head">
        <h2>Recent sales across the marketplace</h2>
        <a href={~p"/marketplace/recent-sales"} class="marketplace-link">View all</a>
      </div>
      <p class="marketplace-section-lead">See what avatars sold for recently.</p>
      <div class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card
          :for={listing <- @overview["recentSales"]}
          listing={listing}
          variant="sold"
          show_collection
          user_id={@user_id}
        />
      </div>
    </section>

    <MarketplaceComponents.footer_help />
    """
  end

  defp render_ending_soon(assigns) do
    ~H"""
    <header class="marketplace-hero">
      <h1>Closing soon</h1>
      <p class="lead">These auctions end within the next hour — place your bid before time runs out.</p>
    </header>

    <MarketplaceComponents.breadcrumbs
      segments={[
        {"All collections", ~p"/marketplace"},
        {"Closing soon", nil}
      ]}
    />

    <MarketplaceComponents.ending_soon_guest_cta :if={is_nil(@user_id) or @user_id == ""} />

    <section class="panel">
      <MarketplaceComponents.collection_tip />
      <div class="marketplace-collection-toolbar">
        <p class="marketplace-toolbar-count">
          {Presenter.items_for_sale_label(length(@listings))}
        </p>
        <MarketplaceComponents.sort_select options={@sort_options} value={@sort} />
      </div>
      <MarketplaceComponents.ending_soon_refresh_note :if={@listings != []} />
      <MarketplaceComponents.listing_grid :if={@listings != []} sort={@sort}>
        <MarketplaceComponents.listing_card
          :for={listing <- @listings}
          listing={listing}
          show_collection
          user_id={@user_id}
        />
      </MarketplaceComponents.listing_grid>
      <MarketplaceComponents.empty_ending_soon :if={@listings == []} />
    </section>

    <MarketplaceComponents.subpage_footer signed_in={is_binary(@user_id) and @user_id != ""} />
    """
  end

  defp render_recent_sales(assigns) do
    ~H"""
    <header class="marketplace-hero">
      <h1>Recent sales</h1>
      <p class="lead">Completed auctions across all character collections — see what avatars sold for.</p>
    </header>

    <MarketplaceComponents.breadcrumbs
      segments={[
        {"All collections", ~p"/marketplace"},
        {"Recent sales", nil}
      ]}
    />

    <MarketplaceComponents.recent_sales_guest_cta :if={is_nil(@user_id) or @user_id == ""} />

    <section class="panel">
      <div class="marketplace-collection-toolbar">
        <p class="marketplace-toolbar-count">
          {sales_count_label(length(@listings))}
        </p>
        <MarketplaceComponents.sort_select
          options={@sales_sort_options}
          value={@sort}
          name="sales_sort"
        />
      </div>
      <MarketplaceComponents.recent_sales_refresh_note :if={@listings != []} />
      <div :if={@listings != []} class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card
          :for={listing <- @listings}
          listing={listing}
          variant="sold"
          show_collection
          user_id={@user_id}
        />
      </div>
      <MarketplaceComponents.empty_sales
        :if={@listings == []}
        message="When avatars sell on the marketplace, they'll show up here with the final price."
        show_actions
      />
    </section>

    <MarketplaceComponents.subpage_footer signed_in={is_binary(@user_id) and @user_id != ""} />
    """
  end

  defp render_character(assigns) do
    filtered_listings =
      if assigns.character do
        filter_listings(assigns.listings, assigns.listing_filter)
      else
        []
      end

    character_id = assigns.character && assigns.character["character"]["id"]
    hub = assigns.character && assigns.character["hub"]

    ending_soon_in_collection =
      if assigns.listings do
        Enum.count(assigns.listings, & &1["endingSoon"])
      else
        0
      end

    assigns =
      assigns
      |> assign(:filtered_listings, filtered_listings)
      |> assign(:character_id, character_id)
      |> assign(:hub, hub)
      |> assign(:ending_soon_in_collection, ending_soon_in_collection)

    ~H"""
    <MarketplaceComponents.collection_skeleton :if={@page_loading} />

    <div :if={not @page_loading and @character}>
      <MarketplaceComponents.breadcrumbs
        segments={[
          {"All collections", ~p"/marketplace"},
          {@character["character"]["name"], nil}
        ]}
      />

      <MarketplaceComponents.collection_hero
        character={@character["character"]}
        hub={@character["hub"]}
        signed_in={is_binary(@user_id) and @user_id != ""}
        sort={@sort}
        ending_soon_count={@ending_soon_in_collection}
      />

      <MarketplaceComponents.collection_guest_cta
        :if={is_nil(@user_id) or @user_id == ""}
        character_name={@character["character"]["name"]}
      />

      <MarketplaceComponents.collection_subnav
        character_id={@character_id}
        active_tab={@collection_tab}
        for_sale_count={@hub["activeAuctions"] || 0}
        sold_count={length(@recent_sales)}
        sort={@sort}
      />

      <%= case @collection_tab do %>
        <% :for_sale -> %>
          <section class="panel marketplace-collection-panel">
            <div class="marketplace-section-head">
              <h2>Items for sale</h2>
            </div>
            <MarketplaceComponents.collection_toolbar
              active_filter={@listing_filter}
              sort_options={@sort_options}
              sort={@sort}
              item_count={length(@filtered_listings)}
            />
            <MarketplaceComponents.collection_tip :if={@filtered_listings != []} />
            <MarketplaceComponents.collection_refresh_note :if={@filtered_listings != []} />
            <MarketplaceComponents.listing_grid :if={@filtered_listings != []} sort={@sort}>
              <MarketplaceComponents.listing_card
                :for={listing <- @filtered_listings}
                listing={listing}
                character_id={@character_id}
                user_id={@user_id}
              />
            </MarketplaceComponents.listing_grid>
            <MarketplaceComponents.empty_listings
              :if={@filtered_listings == []}
              title={empty_listings_title(@listing_filter)}
              message={empty_listings_message(@character["character"]["name"], @listing_filter)}
              signed_in={is_binary(@user_id) and @user_id != ""}
            />
          </section>
        <% :sold -> %>
          <section class="panel marketplace-collection-panel">
            <div class="marketplace-section-head">
              <h2>Recently sold</h2>
            </div>
            <div :if={@recent_sales != []} class="marketplace-listing-grid">
              <MarketplaceComponents.listing_card
                :for={listing <- @recent_sales}
                listing={listing}
                character_id={@character_id}
                variant="sold"
              />
            </div>
            <MarketplaceComponents.empty_sales
              :if={@recent_sales == []}
              message={"When #{@character["character"]["name"]} avatars sell, they'll show up here with the final price."}
            />
          </section>
        <% :about -> %>
          <MarketplaceComponents.collection_about
            character_name={@character["character"]["name"]}
            price_history={@price_history}
            floor_price={@hub["floorPrice"]}
          />
      <% end %>

      <MarketplaceComponents.explore_collections characters={@explore_characters} />

      <MarketplaceComponents.subpage_footer signed_in={is_binary(@user_id) and @user_id != ""} />
    </div>
    """
  end

  defp render_listing(assigns) do
    listing = assigns.listing["listing"]
    character = assigns.listing["character"]
    own_listing = assigns.user_id == listing["sellerUid"]
    can_bid = listing["active"] and not own_listing and is_binary(assigns.user_id)

    listing_saved = Map.get(assigns, :listing_saved, false)

    assigns =
      assigns
      |> assign(:listing_detail, listing)
      |> assign(:character_detail, character)
      |> assign(:own_listing, own_listing)
      |> assign(:can_bid, can_bid)
      |> assign(:listing_saved, listing_saved)
      |> assign(
        :listing_url,
        ~p"/marketplace/characters/#{character["id"]}/listings/#{listing["id"]}"
      )

    ~H"""
    <MarketplaceComponents.breadcrumbs
      segments={[
        {"All collections", ~p"/marketplace"},
        {@character_detail["name"], ~p"/marketplace/characters/#{@character_detail["id"]}"},
        {@listing_detail["title"], nil}
      ]}
    />

    <MarketplaceComponents.listing_detail
      listing={@listing_detail}
      character={@character_detail}
      credits={@credits}
      bid_amount={@bid_amount}
      can_bid={@can_bid}
      own_listing={@own_listing}
      show_seller_cancel={@own_listing}
      signed_in={is_binary(@user_id) and @user_id != ""}
      listing_saved={@listing_saved}
      user_id={@user_id}
      related_listings={@related_listings}
      listing_url={@listing_url}
    />

    <MarketplaceComponents.subpage_footer signed_in={is_binary(@user_id) and @user_id != ""} />
    """
  end

  defp render_my(assigns) do
    ~H"""
    <MarketplaceComponents.breadcrumbs
      segments={[
        {"All collections", ~p"/marketplace"},
        {"My activity", nil}
      ]}
    />

    <header class="marketplace-hero">
      <h1>My activity</h1>
      <p class="lead">
        Track what you're selling, what you're winning, and avatars you've purchased.
        Won auctions appear under Purchases and in
        <a href={~p"/forge/collection"} class="marketplace-link">My avatars</a>.
      </p>
    </header>

    <MarketplaceComponents.activity_summary
      selling_count={length(@my_selling)}
      winning_count={length(@my_bidding)}
      purchases_count={length(@my_purchases)}
      sales_count={length(@my_sales)}
      credits={@credits}
      ending_soon_count={@ending_soon_count}
    />

    <MarketplaceComponents.activity_subnav
      selling_count={length(@my_selling)}
      winning_count={length(@my_bidding)}
      purchases_count={length(@my_purchases)}
      sales_count={length(@my_sales)}
      saved_count={length(@my_saved)}
      active_tab={@activity_tab}
    />

    <MarketplaceComponents.activity_journey_map />

    <MarketplaceComponents.activity_refresh_note />

    <section
      id="selling"
      class={[
        "panel",
        "marketplace-activity-section",
        @activity_tab != :selling && "marketplace-activity-hidden"
      ]}
    >
      <h2>What I'm selling</h2>
      <p class="marketplace-section-lead">Live listings from your inventory across all collections.</p>
      <MarketplaceComponents.selling_tip
        :if={@my_selling != [] and Enum.any?(@my_selling, &(Map.get(&1, "bidCount", 0) == 0))}
      />
      <div :if={@my_selling != []} class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card
          :for={listing <- @my_selling}
          listing={listing}
          show_collection
          show_seller_actions
          user_id={@user_id}
        />
      </div>
      <MarketplaceComponents.empty_listings
        :if={@my_selling == []}
        title="Nothing listed yet"
        message="Choose an avatar from My avatars and list it here. Only avatars with a finished image can be sold."
        signed_in
      />
    </section>

    <section
      id="winning"
      class={[
        "panel",
        "marketplace-activity-section",
        @activity_tab != :winning && "marketplace-activity-hidden"
      ]}
    >
      <h2>What I'm winning</h2>
      <p class="marketplace-section-lead">Auctions where your bid is currently the highest.</p>
      <MarketplaceComponents.winning_tip :if={@my_bidding != []} />
      <div :if={@my_bidding != []} class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card
          :for={listing <- @my_bidding}
          listing={listing}
          show_collection
          variant="winning"
          user_id={@user_id}
        />
      </div>
      <div :if={@my_bidding == []} class="marketplace-empty-state marketplace-empty-state-compact">
        <h3>No active winning bids</h3>
        <p>You're not the high bidder on any live auctions right now. Browse collections to find something you like.</p>
        <div class="marketplace-empty-actions">
          <a href={~p"/marketplace"} class="button">Browse collections</a>
          <a
            :if={@ending_soon_count > 0}
            href={~p"/marketplace/ending-soon"}
            class="button marketplace-button-secondary"
          >
            Closing soon ({@ending_soon_count})
          </a>
        </div>
      </div>
    </section>

    <section
      id="purchases"
      class={[
        "panel",
        "marketplace-activity-section",
        @activity_tab != :purchases && "marketplace-activity-hidden"
      ]}
    >
      <h2>Purchases</h2>
      <p class="marketplace-section-lead">Avatars you won at auction — ownership is in your inventory.</p>
      <MarketplaceComponents.purchases_tip :if={@my_purchases != []} />
      <div :if={@my_purchases != []} class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card
          :for={listing <- @my_purchases}
          listing={listing}
          show_collection
          variant="purchase"
          user_id={@user_id}
        />
      </div>
      <div :if={@my_purchases == []} class="marketplace-empty-state marketplace-empty-state-compact">
        <h3>No purchases yet</h3>
        <p>
          When you win an auction, the avatar appears here and in
          <a href={~p"/forge/collection"} class="marketplace-link">My avatars</a>.
        </p>
        <div class="marketplace-empty-actions">
          <a href={~p"/marketplace"} class="button">Browse collections</a>
          <a href={~p"/marketplace/ending-soon"} class="button marketplace-button-secondary">
            Closing soon
          </a>
        </div>
      </div>
    </section>

    <section
      id="sales"
      class={[
        "panel",
        "marketplace-activity-section",
        @activity_tab != :sales && "marketplace-activity-hidden"
      ]}
    >
      <h2>Sales</h2>
      <p class="marketplace-section-lead">Avatars you sold — credits were deposited when each auction settled.</p>
      <MarketplaceComponents.sales_tip :if={@my_sales != []} />
      <div :if={@my_sales != []} class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card
          :for={listing <- @my_sales}
          listing={listing}
          show_collection
          variant="sold"
          user_id={@user_id}
        />
      </div>
      <div :if={@my_sales == []} class="marketplace-empty-state marketplace-empty-state-compact">
        <h3>No completed sales yet</h3>
        <p>List an avatar from My avatars to start selling. Sales appear here after an auction settles.</p>
        <div class="marketplace-empty-actions">
          <a href={~p"/marketplace/sell"} class="button">Sell an avatar</a>
          <a href={~p"/forge/collection"} class="button marketplace-button-secondary">My avatars</a>
        </div>
      </div>
    </section>

    <section
      id="saved"
      class={[
        "panel",
        "marketplace-activity-section",
        @activity_tab != :saved && "marketplace-activity-hidden"
      ]}
    >
      <h2>Saved listings</h2>
      <p class="marketplace-section-lead">
        Auctions you bookmarked to track — bid when you're ready or watch for ending-soon deals.
      </p>
      <MarketplaceComponents.saved_listings_tip :if={@my_saved != []} />
      <div :if={@my_saved != []} class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card
          :for={listing <- @my_saved}
          listing={listing}
          show_collection
          user_id={@user_id}
        />
      </div>
      <div :if={@my_saved == []} class="marketplace-empty-state marketplace-empty-state-compact">
        <h3>No saved listings yet</h3>
        <p>Tap Save on any listing to bookmark it here. Great for auctions you want to watch before bidding.</p>
        <div class="marketplace-empty-actions">
          <a href={~p"/marketplace"} class="button">Browse collections</a>
          <a
            :if={@ending_soon_count > 0}
            href={~p"/marketplace/ending-soon"}
            class="button marketplace-button-secondary"
          >
            Closing soon ({@ending_soon_count})
          </a>
        </div>
      </div>
    </section>

    <MarketplaceComponents.subpage_footer signed_in />
    """
  end

  defp render_sell(assigns) do
    selected =
      Enum.find(assigns.sellable, &(&1["collectibleId"] == assigns.sell_collectible_id))

    sell_floor =
      case selected do
        %{"characterId" => character_id} -> Map.get(assigns.character_floors, character_id)
        _ -> nil
      end

    assigns =
      assigns
      |> assign(:selected_sellable, selected)
      |> assign(:sell_floor, sell_floor)

    ~H"""
    <MarketplaceComponents.breadcrumbs
      segments={[
        {"All collections", ~p"/marketplace"},
        {"Sell an avatar", nil}
      ]}
    />

    <header class="marketplace-hero">
      <h1>Sell an avatar</h1>
      <p class="lead">Pick a collected avatar from your inventory and choose a starting price in credits.</p>
    </header>

    <MarketplaceComponents.sell_credits_hint credits={@credits} />

    <section class="panel marketplace-sell-panel">
      <details class="marketplace-help-details" open>
        <summary>Quick guide for sellers</summary>
        <ol class="marketplace-help-list">
          <li>Only avatars you've fully collected (with a generated image) can be listed.</li>
          <li>Set a starting price — that's the minimum first bid buyers can place.</li>
          <li>Your auction runs for several days. The highest bid when time runs out wins.</li>
        </ol>
      </details>

      <MarketplaceComponents.empty_listings
        :if={@sellable == []}
        title="No avatars ready to sell"
        message="Collect avatars in the Forge first. When an image finishes generating, it appears in My avatars and can be listed here."
        signed_in
      />

      <form :if={@sellable != []} phx-submit="create_listing" phx-change="sell_form" class="marketplace-sell-form">
        <MarketplaceComponents.sell_preview item={@selected_sellable} start_price={@sell_price} />

        <p :if={@selected_sellable} class="marketplace-sell-collection-link">
          <a href={~p"/marketplace/characters/#{@selected_sellable["characterId"]}"} class="marketplace-link">
            View {@selected_sellable["characterName"]} marketplace →
          </a>
        </p>

        <label>
          Choose avatar
          <select name="collectibleId" required>
            <option
              :for={item <- @sellable}
              value={item["collectibleId"]}
              selected={item["collectibleId"] == @sell_collectible_id}
            >
              {item["title"]} · {item["characterName"]}
            </option>
          </select>
        </label>

        <label>
          Starting price (credits)
          <input type="number" name="startPrice" min="1" value={@sell_price} required />
          <span class="marketplace-field-hint">This is the lowest bid someone can place first.</span>
        </label>

        <MarketplaceComponents.sell_price_chips price={@sell_price} floor={@sell_floor} />

        <MarketplaceComponents.sell_floor_hint
          :if={is_integer(@sell_floor)}
          floor={@sell_floor}
          price={@sell_price}
        />

        <label>
          Listing title (optional)
          <input type="text" name="title" placeholder="e.g. Neon variant · limited pull" />
        </label>

        <MarketplaceComponents.sell_review_box price={@sell_price} />

        <.button type="submit" phx-disable-with="Starting auction…">Start auction</.button>
      </form>
    </section>

    <MarketplaceComponents.subpage_footer signed_in />
    """
  end

  @impl true
  def handle_info(:refresh_activity, socket) do
    if socket.assigns[:poll_paused] do
      Process.send_after(self(), :refresh_activity, @poll_pause_retry_ms)
      {:noreply, socket}
    else
      do_refresh_activity(socket)
    end
  end

  @impl true
  def handle_info(:refresh_recent_sales, socket) do
    if socket.assigns[:poll_paused] do
      Process.send_after(self(), :refresh_recent_sales, @poll_pause_retry_ms)
      {:noreply, socket}
    else
      do_refresh_recent_sales(socket)
    end
  end

  @impl true
  def handle_info(:refresh_index, socket) do
    if socket.assigns[:poll_paused] do
      Process.send_after(self(), :refresh_index, @poll_pause_retry_ms)
      {:noreply, socket}
    else
      do_refresh_index(socket)
    end
  end

  @impl true
  def handle_info(:refresh_ending_soon, socket) do
    if socket.assigns[:poll_paused] do
      Process.send_after(self(), :refresh_ending_soon, @poll_pause_retry_ms)
      {:noreply, socket}
    else
      do_refresh_ending_soon(socket)
    end
  end

  @impl true
  def handle_info(:refresh_collection, socket) do
    if socket.assigns[:poll_paused] do
      Process.send_after(self(), :refresh_collection, @poll_pause_retry_ms)
      {:noreply, socket}
    else
      do_refresh_collection(socket)
    end
  end

  @impl true
  def handle_info(:refresh_listing, socket) do
    if socket.assigns[:poll_paused] do
      Process.send_after(self(), :refresh_listing, @poll_pause_retry_ms)
      {:noreply, socket}
    else
      do_refresh_listing(socket)
    end
  end

  @impl true
  def handle_info({:load_character_page, params}, socket) do
    socket =
      socket
      |> apply_action(:character, params)
      |> assign(:page_loading, false)
      |> then(fn sock ->
        if Phoenix.LiveView.connected?(sock) do
          character_id = get_in(sock.assigns, [:character, "character", "id"])

          if is_binary(character_id) do
            MarketplaceLiveSync.subscribe_character(sock, character_id)
          else
            sock
          end
        else
          sock
        end
      end)

    if Phoenix.LiveView.connected?(socket) do
      Process.send_after(self(), :refresh_collection, @collection_refresh_ms)
    end

    {:noreply, socket}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{topic: "marketplace:auction:" <> _} = broadcast, socket) do
    {:noreply, MarketplaceLiveSync.handle_auction_event(socket, broadcast)}
  end

  def handle_info(%Phoenix.Socket.Broadcast{topic: "marketplace:character:" <> _} = broadcast, socket) do
    {:noreply, MarketplaceLiveSync.handle_auction_event(socket, broadcast)}
  end

  def handle_info(%Phoenix.Socket.Broadcast{topic: "marketplace:ending_soon"} = broadcast, socket) do
    {:noreply, MarketplaceLiveSync.handle_auction_event(socket, broadcast)}
  end

  def handle_info(%Phoenix.Socket.Broadcast{topic: "marketplace:user:" <> _} = broadcast, socket) do
    {:noreply, MarketplaceLiveSync.handle_user_event(socket, broadcast)}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_changed", payload: %{banner: banner}}, socket) do
    {:noreply, assign(socket, :rotation_banner, banner)}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "pull_collected", payload: payload}, socket) do
    {:noreply, GachaLiveSync.handle_pull_collected(socket, payload)}
  end

  defp do_refresh_activity(socket) do
    if socket.assigns.live_action == :my and is_binary(socket.assigns.user_id) do
      uid = socket.assigns.user_id
      old_winning_ids = MapSet.new(Enum.map(socket.assigns.my_bidding, & &1["id"]))
      old_selling = socket.assigns.my_selling

      socket =
        with {:ok, selling} <- Marketplace.list_seller_auctions(uid),
             {:ok, bidding} <- Marketplace.list_bidder_auctions(uid),
             {:ok, saved} <- Marketplace.list_saved_auctions(uid),
             {:ok, purchases} <- Marketplace.list_buyer_purchases(uid),
             {:ok, sales} <- Marketplace.list_seller_sales(uid) do
          new_winning_ids = MapSet.new(Enum.map(bidding, & &1["id"]))
          lost = MapSet.difference(old_winning_ids, new_winning_ids)

          new_bid_count =
            Enum.count(selling, fn listing ->
              old = Enum.find(old_selling, &(&1["id"] == listing["id"]))

              old &&
                Map.get(old, "bidCount", 0) == 0 &&
                Map.get(listing, "bidCount", 0) > 0
            end)

          socket =
            socket
            |> assign(:my_selling, selling)
            |> assign(:my_bidding, bidding)
            |> assign(:my_saved, saved)
            |> assign(:my_purchases, purchases)
            |> assign(:my_sales, sales)
            |> assign(:credits, user_credits(socket))

          socket =
            case Marketplace.overview() do
              {:ok, overview} -> assign(socket, :ending_soon_count, overview["endingSoonCount"])
              _ -> socket
            end

          cond do
            MapSet.size(old_winning_ids) > 0 and MapSet.size(lost) > 0 ->
              count = MapSet.size(lost)

              message =
                if count == 1,
                  do: "You've been outbid — your credits were returned",
                  else: "You've been outbid on #{count} auctions — credits returned"

              put_flash(socket, :error, message)

            new_bid_count > 0 ->
              message =
                if new_bid_count == 1,
                  do: "You received a new bid on your listing",
                  else: "You received new bids on #{new_bid_count} listings"

              put_flash(socket, :info, message)

            true ->
              socket
          end
        else
          _ -> socket
        end

      Process.send_after(self(), :refresh_activity, poll_interval(@activity_refresh_ms, @activity_refresh_idle_ms, socket))
      {:noreply, socket}
    else
      {:noreply, socket}
    end
  end

  defp do_refresh_recent_sales(socket) do
    if socket.assigns.live_action == :recent_sales do
      socket =
        with {:ok, sales} <- Marketplace.recent_sales(24),
             {:ok, overview} <- Marketplace.overview() do
          socket
          |> assign(:listings, sort_sales(sales, socket.assigns.sort))
          |> assign(:ending_soon_count, overview["endingSoonCount"])
          |> assign(:credits, user_credits(socket))
        else
          _ -> socket
        end

      Process.send_after(self(), :refresh_recent_sales, @recent_sales_refresh_ms)
      {:noreply, socket}
    else
      {:noreply, socket}
    end
  end

  defp do_refresh_index(socket) do
    if socket.assigns.live_action == :index do
      socket =
        with {:ok, overview} <- Marketplace.overview(),
             {:ok, characters} <-
               Marketplace.browse_characters(category: socket.assigns.category_filter) do
          socket
          |> assign(:overview, overview)
          |> assign(:characters, characters)
          |> assign(:ending_soon_count, overview["endingSoonCount"])
          |> assign(:credits, user_credits(socket))
          |> assign_inventory_summary()
        else
          _ -> socket
        end

      Process.send_after(self(), :refresh_index, poll_interval(@index_refresh_ms, @index_refresh_idle_ms, socket))
      {:noreply, socket}
    else
      {:noreply, socket}
    end
  end

  defp do_refresh_ending_soon(socket) do
    if socket.assigns.live_action == :ending_soon do
      socket =
        with {:ok, listings} <-
               Marketplace.discover_auctions(ending_soon: true, sort: socket.assigns.sort),
             {:ok, overview} <- Marketplace.overview() do
          socket
          |> assign(:listings, listings)
          |> assign(:ending_soon_count, overview["endingSoonCount"])
          |> assign(:credits, user_credits(socket))
        else
          _ -> socket
        end

      Process.send_after(self(), :refresh_ending_soon, poll_interval(@ending_soon_refresh_ms, @ending_soon_refresh_idle_ms, socket))
      {:noreply, socket}
    else
      {:noreply, socket}
    end
  end

  defp do_refresh_collection(socket) do
    if socket.assigns.live_action == :character and socket.assigns.character do
      character_id = socket.assigns.character["character"]["id"]

      socket =
        case Marketplace.list_auctions(character_id,
               status: :active,
               sort: parse_sort(socket.assigns.sort)
             ) do
          {:ok, listings} ->
            assign(socket, :listings, listings)

          _ ->
            socket
        end

      socket =
        if socket.assigns.collection_tab == :sold do
          case Marketplace.list_character_sales(character_id) do
            {:ok, sales} -> assign(socket, :recent_sales, sales)
            _ -> socket
          end
        else
          socket
        end

      Process.send_after(self(), :refresh_collection, poll_interval(@collection_refresh_ms, @collection_refresh_idle_ms, socket))
      {:noreply, socket}
    else
      {:noreply, socket}
    end
  end

  defp do_refresh_listing(socket) do
    if socket.assigns.live_action == :listing and socket.assigns.listing do
      character_id = socket.assigns.listing["character"]["id"]
      auction_id = socket.assigns.listing["listing"]["id"]
      old_listing = socket.assigns.listing["listing"]
      user_id = socket.assigns.user_id
      was_winning = old_listing["highestBidderUid"] == user_id

      socket =
        case Marketplace.get_listing(character_id, auction_id) do
          {:ok, payload} ->
            listing = payload["listing"]
            now_winning = listing["highestBidderUid"] == user_id

            socket =
              socket
              |> assign(:listing, payload)
              |> assign(:bid_amount, listing["minimumBid"])
              |> assign(:credits, user_credits(socket))
              |> refresh_related_listings(character_id, auction_id)

            cond do
              was_winning and not now_winning and listing["active"] ->
                put_flash(socket, :error, "You've been outbid — your credits were returned")

              old_listing["active"] and not listing["active"] ->
                put_flash(socket, :info, "This auction has ended")

              true ->
                socket
            end

          _ ->
            socket
        end

      {base_ms, idle_ms} =
        case socket.assigns.listing do
          %{"listing" => %{"endingSoon" => true}} -> {@listing_refresh_urgent_ms, @listing_refresh_urgent_idle_ms}
          _ -> {@listing_refresh_ms, @listing_refresh_idle_ms}
        end

      Process.send_after(self(), :refresh_listing, poll_interval(base_ms, idle_ms, socket))
      {:noreply, socket}
    else
      {:noreply, socket}
    end
  end

  @impl true
  def handle_event("marketplace_visibility", %{"visible" => visible}, socket) do
    paused = visible not in [true, "true"]
    {:noreply, assign(socket, :poll_paused, paused)}
  end

  @impl true
  def handle_event("browse_sort", %{"browse_sort" => sort}, socket) do
    path = index_path(socket.assigns.category_filter, socket.assigns.search_query, socket.assigns.browse_view, sort)
    {:noreply, socket |> assign(:browse_sort, sort) |> push_patch(to: path)}
  end

  def handle_event("adjust_bid", %{"reset" => "min"}, socket) do
    min = socket.assigns.listing["listing"]["minimumBid"]
    {:noreply, assign(socket, :bid_amount, min)}
  end

  def handle_event("adjust_bid", %{"delta" => delta}, socket) do
    listing = socket.assigns.listing["listing"]
    current = socket.assigns.bid_amount || listing["minimumBid"]
    min = listing["minimumBid"]

    {increment, _} = Integer.parse(to_string(delta))
    next = max(current + increment, min)

    {:noreply, assign(socket, :bid_amount, next)}
  end

  def handle_event("filter_category", %{"category" => category}, socket) do
    path = index_path(category, socket.assigns.search_query, socket.assigns.browse_view, socket.assigns.browse_sort)

    {:noreply, socket |> assign(:category_filter, category) |> push_patch(to: path)}
  end

  def handle_event("search", %{"q" => query}, socket) do
    path = index_path(socket.assigns.category_filter, query, socket.assigns.browse_view, socket.assigns.browse_sort)

    {:noreply, socket |> assign(:search_query, query) |> push_patch(to: path)}
  end

  def handle_event("toggle_saved_listing", %{"character-id" => character_id, "auction-id" => auction_id}, socket) do
    uid = socket.assigns.user_id

    case Marketplace.toggle_saved_listing(uid, character_id, auction_id) do
      {:ok, true} ->
        socket =
          socket
          |> put_flash(:info, "Listing saved — find it in My activity → Saved")
          |> assign(:listing_saved, true)

        socket =
          if socket.assigns.live_action == :my do
            case Marketplace.list_saved_auctions(uid) do
              {:ok, saved} -> assign(socket, :my_saved, saved)
              _ -> socket
            end
          else
            socket
          end

        {:noreply, socket}

      {:ok, false} ->
        socket =
          socket
          |> put_flash(:info, "Removed from saved listings")
          |> assign(:listing_saved, false)

        socket =
          if socket.assigns.live_action == :my do
            case Marketplace.list_saved_auctions(uid) do
              {:ok, saved} -> assign(socket, :my_saved, saved)
              _ -> socket
            end
          else
            socket
          end

        {:noreply, socket}

      _ ->
        {:noreply, put_flash(socket, :error, "Could not update saved listing")}
    end
  end

  def handle_event("quick_bid", _, socket) do
    listing = socket.assigns.listing["listing"]
    uid = socket.assigns.user_id
    amount = listing["minimumBid"]

    case Marketplace.place_bid(uid, listing["characterId"], listing["id"], amount) do
        {:ok, _} ->
        {:noreply,
         socket
         |> reload_listing_page(listing["characterId"], listing["id"])
         |> assign_winning_count()
         |> MarketplaceLiveSync.push_live_stats()
         |> put_flash(:info, "Bid placed — you're the high bidder at #{amount} credits")}

      {:error, :bid_too_low} ->
        {:noreply, put_flash(socket, :error, "Bid is below the minimum")}

      {:error, :insufficient_credits} ->
        {:noreply, put_flash(socket, :error, "Not enough credits for this bid")}

      {:error, :cannot_bid_on_own_auction} ->
        {:noreply, put_flash(socket, :error, "You cannot bid on your own listing")}

      {:error, :rate_limited} ->
        {:noreply, put_flash(socket, :error, "Too many bids — wait a moment and try again")}

      _ ->
        {:noreply, put_flash(socket, :error, "Could not place bid")}
    end
  end

  def handle_event("set_bid_max", _, socket) do
    listing = socket.assigns.listing["listing"]
    credits = socket.assigns.credits
    min = listing["minimumBid"]

    if is_integer(credits) and is_integer(min) and credits >= min do
      {:noreply, assign(socket, :bid_amount, credits)}
    else
      {:noreply, socket}
    end
  end

  def handle_event("set_sell_price", %{"price" => price}, socket) do
    {:noreply, assign(socket, :sell_price, parse_int(price, socket.assigns.sell_price))}
  end

  def handle_event("set_sell_floor", _, socket) do
    selected =
      Enum.find(socket.assigns.sellable, &(&1["collectibleId"] == socket.assigns.sell_collectible_id))

    floor =
      case selected do
        %{"characterId" => character_id} -> Map.get(socket.assigns.character_floors, character_id)
        _ -> nil
      end

    if is_integer(floor) and floor > 0 do
      {:noreply, assign(socket, :sell_price, floor)}
    else
      {:noreply, socket}
    end
  end

  def handle_event("cancel_listing", %{"character-id" => character_id, "auction-id" => auction_id}, socket) do
    uid = socket.assigns.user_id

    case Marketplace.cancel_auction(uid, character_id, auction_id) do
      {:ok, _} ->
        socket = put_flash(socket, :info, "Listing removed")

        socket =
          case socket.assigns.live_action do
            :listing ->
              push_navigate(socket, to: ~p"/marketplace/characters/#{character_id}")

            _ ->
              socket
              |> apply_action(:my, %{})
              |> assign(:activity_tab, :selling)
              |> assign_inventory_summary()
          end

        {:noreply, socket}

      {:error, _} ->
        {:noreply, put_flash(socket, :error, "Could not remove listing — it may already have bids")}
    end
  end

  def handle_event("sort", %{"sort" => sort}, socket) do
    path =
      case socket.assigns.live_action do
        :ending_soon ->
          ~p"/marketplace/ending-soon?sort=#{sort}"

        :recent_sales ->
          recent_sales_path(sort)

        :character ->
          if socket.assigns.character do
            character_path(
              socket.assigns.character["character"]["id"],
              socket.assigns.collection_tab,
              sort,
              socket.assigns.listing_filter
            )
          else
            ~p"/marketplace"
          end

        _ ->
          ~p"/marketplace?sort=#{sort}"
      end

    {:noreply, socket |> assign(:sort, sort) |> push_patch(to: path)}
  end

  def handle_event("filter_listings", %{"filter" => filter}, socket) do
    character_id = socket.assigns.character["character"]["id"]

    path =
      character_path(
        character_id,
        socket.assigns.collection_tab,
        socket.assigns.sort,
        filter
      )

    {:noreply, socket |> assign(:listing_filter, filter) |> push_patch(to: path)}
  end

  def handle_event("place_bid", %{"amount" => amount}, socket) do
    listing = socket.assigns.listing["listing"]
    uid = socket.assigns.user_id

    with {parsed, ""} <- Integer.parse(to_string(amount)),
         {:ok, _} <-
           Marketplace.place_bid(
             uid,
             listing["characterId"],
             listing["id"],
             parsed
           ) do
      {:noreply,
       socket
       |> reload_listing_page(listing["characterId"], listing["id"])
       |> assign_winning_count()
       |> MarketplaceLiveSync.push_live_stats()
       |> put_flash(:info, "Bid placed — you're the high bidder at #{parsed} credits")}
    else
      {:error, :bid_too_low} ->
        {:noreply, put_flash(socket, :error, "Bid is below the minimum")}

      {:error, :insufficient_credits} ->
        {:noreply, put_flash(socket, :error, "Not enough credits for this bid")}

      {:error, :cannot_bid_on_own_auction} ->
        {:noreply, put_flash(socket, :error, "You cannot bid on your own listing")}

      {:error, :rate_limited} ->
        {:noreply, put_flash(socket, :error, "Too many bids — wait a moment and try again")}

      _ ->
        {:noreply, put_flash(socket, :error, "Could not place bid")}
    end
  end

  def handle_event("sell_form", params, socket) do
    {:noreply,
     socket
     |> assign(:sell_collectible_id, params["collectibleId"])
     |> assign(:sell_price, parse_int(params["startPrice"], socket.assigns.sell_price))}
  end

  def handle_event("create_listing", params, socket) do
    uid = socket.assigns.user_id

    case Marketplace.create_auction(uid, params) do
      {:ok, auction} ->
        {:noreply,
         socket
         |> put_flash(:info, "Listed for auction")
         |> push_navigate(
           to:
             ~p"/marketplace/characters/#{auction["characterId"]}/listings/#{auction["id"]}"
         )}

      {:error, :already_listed} ->
        {:noreply, put_flash(socket, :error, "This avatar is already listed")}

      {:error, reason} ->
        {:noreply, put_flash(socket, :error, sell_error(reason))}
    end
  end

  defp require_auth(socket, fun) do
    if is_binary(socket.assigns.user_id) and socket.assigns.user_id != "" do
      fun.(socket)
    else
      socket
      |> put_flash(:info, "Sign in to access this page")
      |> push_navigate(to: "/login")
    end
  end

  defp user_credits(socket) do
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

  defp parse_sort("ending_soon"), do: :ending_soon
  defp parse_sort("newest"), do: :newest
  defp parse_sort("price_asc"), do: :price_asc
  defp parse_sort("price_desc"), do: :price_desc
  defp parse_sort(_), do: :ending_soon

  defp parse_int(value, fallback) when is_binary(value) do
    case Integer.parse(value) do
      {parsed, ""} when parsed > 0 -> parsed
      _ -> fallback
    end
  end

  defp parse_int(_, fallback), do: fallback

  defp sell_error(:not_owner), do: "You do not own this avatar"
  defp sell_error(:missing_avatar_image), do: "Avatar image is not ready yet"
  defp sell_error(:invalid_start_price), do: "Enter a valid starting bid"
  defp sell_error(_), do: "Could not create listing"

  defp default_sort(:recent_sales), do: "newest"
  defp default_sort(_), do: "ending_soon"

  defp recent_sales_path(sort) do
    if sort == "newest" do
      ~p"/marketplace/recent-sales"
    else
      ~p"/marketplace/recent-sales?sort=#{sort}"
    end
  end

  defp sort_sales(sales, "price_desc"), do: Enum.sort_by(sales, &sale_price/1, :desc)
  defp sort_sales(sales, "price_asc"), do: Enum.sort_by(sales, &sale_price/1, :asc)
  defp sort_sales(sales, _), do: sales

  defp sale_price(%{"currentBid" => bid}) when is_integer(bid) and bid > 0, do: bid
  defp sale_price(%{"startPrice" => start}) when is_integer(start), do: start
  defp sale_price(_), do: 0

  defp sales_count_label(0), do: "No recent sales"
  defp sales_count_label(1), do: "1 recent sale"
  defp sales_count_label(count) when is_integer(count), do: "#{count} recent sales"

  defp nav_active_tab(:index), do: :browse
  defp nav_active_tab(:recent_sales), do: :browse
  defp nav_active_tab(action), do: action

  defp mobile_nav_tab(:index), do: :browse
  defp mobile_nav_tab(:ending_soon), do: :ending_soon
  defp mobile_nav_tab(:my), do: :my
  defp mobile_nav_tab(:sell), do: :sell
  defp mobile_nav_tab(_), do: :browse

  defp parse_collection_tab("sold"), do: :sold
  defp parse_collection_tab("about"), do: :about
  defp parse_collection_tab(_), do: :for_sale

  defp parse_activity_tab("winning"), do: :winning
  defp parse_activity_tab("purchases"), do: :purchases
  defp parse_activity_tab("sales"), do: :sales
  defp parse_activity_tab("saved"), do: :saved
  defp parse_activity_tab(_), do: :selling

  defp assign_inventory_summary(socket) do
    case socket.assigns.user_id do
      uid when is_binary(uid) and uid != "" ->
        case Marketplace.collection_summary(uid) do
          {:ok, summary} -> assign(socket, :inventory_summary, summary)
          _ -> assign(socket, :inventory_summary, nil)
        end

      _ ->
        assign(socket, :inventory_summary, nil)
    end
  end

  defp assign_winning_count(socket) do
    case socket.assigns.user_id do
      uid when is_binary(uid) and uid != "" ->
        case Marketplace.list_bidder_auctions(uid) do
          {:ok, bidding} -> assign(socket, :winning_count, length(bidding))
          _ -> assign(socket, :winning_count, 0)
        end

      _ ->
        assign(socket, :winning_count, 0)
    end
  end

  defp listing_saved?(socket, character_id, auction_id) do
    case socket.assigns.user_id do
      uid when is_binary(uid) and uid != "" ->
        Marketplace.saved_listing?(uid, character_id, auction_id)

      _ ->
        false
    end
  end

  defp ending_soon_count(%{assigns: %{overview: %{"endingSoonCount" => count}}}), do: count
  defp ending_soon_count(%{assigns: %{ending_soon_count: count}}) when is_integer(count), do: count
  defp ending_soon_count(_), do: 0

  defp filter_characters(characters, query) when query in [nil, ""], do: characters

  defp filter_characters(characters, query) when is_binary(query) do
    needle = String.downcase(String.trim(query))

    Enum.filter(characters, fn character ->
      String.contains?(String.downcase(character["name"] || ""), needle)
    end)
  end

  defp filter_browse_view(characters, "listings"), do: Enum.filter(characters, & &1["hasListings"])
  defp filter_browse_view(characters, _), do: characters

  defp sort_characters(characters, "name_asc") do
    Enum.sort_by(characters, &String.downcase(&1["name"] || ""))
  end

  defp sort_characters(characters, "price_asc") do
    Enum.sort_by(characters, fn c ->
      c["floorPrice"] || 999_999_999
    end)
  end

  defp sort_characters(characters, _) do
    Enum.sort_by(characters, fn c ->
      {-c["activeAuctions"], String.downcase(c["name"] || "")}
    end)
  end

  defp index_path(category, query, view, browse_sort) do
    params =
      []
      |> maybe_query_param("category", if(category != "", do: category, else: nil))
      |> maybe_query_param("q", if(query != "", do: query, else: nil))
      |> maybe_query_param("view", if(view != "all", do: view, else: nil))
      |> maybe_query_param("browse_sort", if(browse_sort != "listings_desc", do: browse_sort, else: nil))

    base = ~p"/marketplace"

    case params do
      [] -> base
      _ -> base <> "?" <> URI.encode_query(params)
    end
  end

  defp filter_listings(listings, "ending_soon") do
    Enum.filter(listings, & &1["endingSoon"])
  end

  defp filter_listings(listings, _), do: listings

  defp character_path(character_id, tab, sort, filter) do
    params =
      []
      |> maybe_query_param("tab", tab_query(tab))
      |> maybe_query_param("sort", if(sort != "ending_soon", do: sort, else: nil))
      |> maybe_query_param("filter", if(filter != "all", do: filter, else: nil))

    base = ~p"/marketplace/characters/#{character_id}"

    case params do
      [] -> base
      _ -> base <> "?" <> URI.encode_query(params)
    end
  end

  defp tab_query(:for_sale), do: nil
  defp tab_query(:sold), do: "sold"
  defp tab_query(:about), do: "about"

  defp maybe_query_param(params, _key, nil), do: params
  defp maybe_query_param(params, _key, ""), do: params
  defp maybe_query_param(params, key, value), do: [{key, value} | params]

  defp empty_listings_title("ending_soon"), do: "Nothing closing soon"
  defp empty_listings_title(_), do: "Nothing for sale yet"

  defp empty_listings_message(name, "ending_soon") do
    "No #{name} auctions are closing within the next hour. Try the All filter or check back later."
  end

  defp empty_listings_message(name, _) do
    "Be the first to list a #{name} avatar — or open packs in the Forge to collect one."
  end

  defp load_rotation_banner do
    case Gacha.rotation_banner() do
      {:ok, banner} -> banner
      _ -> nil
    end
  end

  defp reload_listing_page(socket, character_id, auction_id) do
    with {:ok, payload} <- Marketplace.get_listing(character_id, auction_id) do
      listing = payload["listing"]

      socket
      |> assign(:listing, payload)
      |> refresh_related_listings(character_id, auction_id)
      |> assign(:bid_amount, listing["minimumBid"])
      |> assign(:credits, user_credits(socket))
      |> assign(:last_live_sync_at, System.monotonic_time(:millisecond))
      |> MarketplaceLiveSync.push_listing_updated(listing, :bid)
    else
      _ -> socket
    end
  end

  defp poll_interval(base_ms, idle_ms, socket) do
    case socket.assigns[:last_live_sync_at] do
      ts when is_integer(ts) ->
        if System.monotonic_time(:millisecond) - ts < @live_sync_grace_ms, do: idle_ms, else: base_ms

      _ ->
        base_ms
    end
  end

  defp refresh_related_listings(socket, character_id, auction_id) do
    case Marketplace.list_auctions(character_id, status: :active, sort: :ending_soon) do
      {:ok, all_listings} ->
        related =
          all_listings
          |> Enum.reject(&(&1["id"] == auction_id))
          |> Enum.take(4)

        assign(socket, :related_listings, related)

      _ ->
        socket
    end
  end
end
