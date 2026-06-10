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
  alias AvatarBackendWeb.{GachaComponents, GachaLiveSync, MarketplaceComponents}

  @sort_options [
    {"Ending soon", "ending_soon"},
    {"Price: low to high", "price_asc"},
    {"Price: high to low", "price_desc"},
    {"Newest", "newest"}
  ]

  @impl true
  def mount(_params, _session, socket) do
    {:ok,
     socket
     |> GachaLiveSync.subscribe()
     |> assign(:nav_active, :marketplace)
     |> assign(:page_title, "Marketplace")
     |> assign(:sort, "ending_soon")
     |> assign(:category_filter, "")
     |> assign(:bid_amount, nil)
     |> assign(:sell_price, nil)
     |> assign(:sell_collectible_id, nil)}
  end

  @impl true
  def handle_params(params, _uri, socket) do
    socket =
      socket
      |> assign(:category_filter, params["category"] || "")
      |> assign(:sort, params["sort"] || "ending_soon")
      |> assign(:sort_options, @sort_options)

    {:noreply, apply_action(socket, socket.assigns.live_action, params)}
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
    else
      _ -> socket |> put_flash(:error, "Marketplace is temporarily unavailable")
    end
  end

  defp apply_action(socket, :ending_soon, _params) do
    with {:ok, listings} <-
           Marketplace.discover_auctions(ending_soon: true, sort: socket.assigns.sort) do
      socket
      |> assign(:page_title, "Ending soon")
      |> assign(:listings, listings)
      |> assign(:characters, [])
      |> assign(:character, nil)
      |> assign(:listing, nil)
      |> assign(:overview, nil)
      |> assign(:credits, user_credits(socket))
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
           ) do
      socket
      |> assign(:page_title, marketplace["character"]["name"])
      |> assign(:character, marketplace)
      |> assign(:listings, listings)
      |> assign(:characters, [])
      |> assign(:listing, nil)
      |> assign(:overview, nil)
      |> assign(:credits, user_credits(socket))
    else
      {:error, :character_not_found} ->
        socket
        |> put_flash(:error, "Character collection not found")
        |> push_navigate(to: ~p"/marketplace")

      _ ->
        socket |> put_flash(:error, "Could not load collection")
    end
  end

  defp apply_action(socket, :listing, %{"character_id" => character_id, "auction_id" => auction_id}) do
    with {:ok, payload} <- Marketplace.get_listing(character_id, auction_id) do
      listing = payload["listing"]

      socket
      |> assign(:page_title, listing["title"] || "Listing")
      |> assign(:listing, payload)
      |> assign(:characters, [])
      |> assign(:character, nil)
      |> assign(:listings, [])
      |> assign(:overview, nil)
      |> assign(:bid_amount, listing["minimumBid"])
      |> assign(:credits, user_credits(socket))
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
           {:ok, bidding} <- Marketplace.list_bidder_auctions(uid) do
        socket
        |> assign(:page_title, "My activity")
        |> assign(:my_selling, selling)
        |> assign(:my_bidding, bidding)
        |> assign(:characters, [])
        |> assign(:listings, [])
        |> assign(:character, nil)
        |> assign(:listing, nil)
        |> assign(:overview, nil)
        |> assign(:credits, user_credits(socket))
      else
        _ -> socket |> put_flash(:error, "Could not load your activity")
      end
    end)
  end

  defp apply_action(socket, :sell, _params) do
    require_auth(socket, fn socket ->
      with {:ok, sellable} <- Marketplace.list_sellable_collectibles(socket.assigns.user_id) do
        first = List.first(sellable)

        socket
        |> assign(:page_title, "Sell an avatar")
        |> assign(:sellable, sellable)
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
    assigns = assign(assigns, :nav_active, nav_active_tab(assigns.live_action))

    ~H"""
    <div class="marketplace">
      <MarketplaceComponents.nav_tabs
        active={@nav_active}
        signed_in={is_binary(@user_id) and @user_id != ""}
      />

      <%= case @live_action do %>
        <% :index -> %>
          <.render_index {@assigns} />
        <% :ending_soon -> %>
          <.render_ending_soon {@assigns} />
        <% :character -> %>
          <.render_character {@assigns} />
        <% :listing -> %>
          <.render_listing {@assigns} />
        <% :my -> %>
          <.render_my {@assigns} />
        <% :sell -> %>
          <.render_sell {@assigns} />
      <% end %>
    </div>
    """
  end

  defp render_index(assigns) do
    categories =
      assigns.characters
      |> Enum.map(& &1["category"])
      |> Enum.uniq()
      |> Enum.sort()

    assigns = assign(assigns, :categories, categories)

    ~H"""
    <header class="marketplace-hero">
      <h1>Avatar Marketplace</h1>
      <p class="lead">
        Browse live auctions by base character. Each collection is shared — every seller lists under the same character hub.
      </p>
      <div :if={@overview} class="marketplace-stats">
        <span>{@overview["activeListings"]} live listings</span>
        <span>{@overview["endingSoonCount"]} ending soon</span>
        <span>{@overview["charactersWithListings"]} active collections</span>
      </div>
    </header>

    <GachaComponents.marketplace_banner_strip
      :if={@rotation_banner && @user_id}
      banner={@rotation_banner}
    />

    <section :if={@overview && @overview["endingSoon"] != []} class="panel">
      <div class="marketplace-section-head">
        <h2>Ending soon</h2>
        <a href={~p"/marketplace/ending-soon"} class="marketplace-link">View all</a>
      </div>
      <div class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card
          :for={listing <- @overview["endingSoon"]}
          listing={listing}
        />
      </div>
    </section>

    <section class="panel">
      <div class="marketplace-section-head">
        <h2>Browse collections</h2>
      </div>
      <MarketplaceComponents.category_filter categories={@categories} active={@category_filter} />
      <div class="marketplace-character-grid">
        <MarketplaceComponents.character_card :for={character <- @characters} character={character} />
      </div>
      <p :if={@characters == []} class="empty">No characters match this filter.</p>
    </section>

    <section :if={@overview && @overview["recentSales"] != []} class="panel">
      <h2>Recent sales</h2>
      <div class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card
          :for={listing <- @overview["recentSales"]}
          listing={listing}
        />
      </div>
    </section>
    """
  end

  defp render_ending_soon(assigns) do
    ~H"""
    <header class="marketplace-hero">
      <h1>Ending soon</h1>
      <p class="lead">Auctions closing within the next hour — place your bid before time runs out.</p>
    </header>

    <section class="panel">
      <MarketplaceComponents.sort_select options={@sort_options} value={@sort} />
      <div class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card :for={listing <- @listings} listing={listing} />
      </div>
      <p :if={@listings == []} class="empty">No auctions are ending soon. Check back later.</p>
    </section>
    """
  end

  defp render_character(assigns) do
    assigns =
      assigns
      |> assign(:character_meta, assigns.character["character"])
      |> assign(:hub_meta, assigns.character["hub"])

    ~H"""
    <MarketplaceComponents.breadcrumbs
      segments={[
        {"Marketplace", ~p"/marketplace"},
        {@character_meta["name"], nil}
      ]}
    />

    <header class="marketplace-hero">
      <p class="marketplace-card-eyebrow">{format_category(@character_meta["category"])}</p>
      <h1>{@character_meta["name"]}</h1>
      <p class="lead">{@hub_meta["listingsLabel"]} · {@hub_meta["salesLabel"]}</p>
      <p :if={@hub_meta["floorPrice"]} class="marketplace-card-price">{@hub_meta["floorPriceLabel"]}</p>
    </header>

    <section class="panel">
      <div class="marketplace-section-head">
        <h2>Live listings</h2>
        <MarketplaceComponents.sort_select options={@sort_options} value={@sort} />
      </div>
      <div class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card
          :for={listing <- @listings}
          listing={listing}
          character_id={@character_meta["id"]}
        />
      </div>
      <p :if={@listings == []} class="empty">
        No live listings for this character yet.
        <a :if={is_binary(@user_id)} href={~p"/marketplace/sell"}>List yours</a>
      </p>
    </section>
    """
  end

  defp render_listing(assigns) do
    listing = assigns.listing["listing"]
    character = assigns.listing["character"]
    own_listing = assigns.user_id == listing["sellerUid"]
    can_bid = listing["active"] and not own_listing and is_binary(assigns.user_id)

    assigns =
      assigns
      |> assign(:listing_detail, listing)
      |> assign(:character_detail, character)
      |> assign(:own_listing, own_listing)
      |> assign(:can_bid, can_bid)

    ~H"""
    <MarketplaceComponents.breadcrumbs
      segments={[
        {"Marketplace", ~p"/marketplace"},
        {@character_detail["name"], ~p"/marketplace/characters/#{@character_detail["id"]}"},
        {@listing_detail["title"], nil}
      ]}
    />

    <section class="marketplace-detail panel">
      <div class="marketplace-detail-media">
        <img src={@listing_detail["imageUrl"]} alt={@listing_detail["title"]} />
        <span :if={@listing_detail["endingSoon"]} class="marketplace-badge-ending">Ending soon</span>
      </div>

      <div class="marketplace-detail-body">
        <p class="marketplace-card-eyebrow">{@listing_detail["statusLabel"]}</p>
        <h1>{@listing_detail["title"]}</h1>
        <p :if={@listing_detail["description"]} class="lead">{@listing_detail["description"]}</p>

        <dl class="marketplace-facts">
          <div>
            <dt>Current price</dt>
            <dd>{@listing_detail["priceLabel"]}</dd>
          </div>
          <div>
            <dt>Time left</dt>
            <dd>{@listing_detail["timeRemainingLabel"]}</dd>
          </div>
          <div>
            <dt>Bids</dt>
            <dd>{@listing_detail["bidCount"]}</dd>
          </div>
          <div :if={@credits}>
            <dt>Your balance</dt>
            <dd>{@credits} credits</dd>
          </div>
        </dl>

        <form
          :if={@can_bid}
          phx-submit="place_bid"
          class="marketplace-bid-form"
        >
          <label>
            Your bid (minimum {@listing_detail["minimumBid"]} credits)
            <input
              type="number"
              name="amount"
              min={@listing_detail["minimumBid"]}
              value={@bid_amount || @listing_detail["minimumBid"]}
              required
            />
          </label>
          <.button type="submit">{@listing_detail["bidActionLabel"]}</.button>
        </form>

        <p :if={not is_binary(@user_id)} class="empty">
          <a href={~p"/login"}>Sign in</a> to place a bid.
        </p>

        <p :if={@own_listing} class="empty">This is your listing.</p>
        <p :if={not @listing_detail["active"]} class="empty">This auction is no longer accepting bids.</p>
      </div>
    </section>
    """
  end

  defp render_my(assigns) do
    ~H"""
    <header class="marketplace-hero">
      <h1>My activity</h1>
      <p class="lead">Track what you're selling and what you're currently winning.</p>
    </header>

    <section class="panel">
      <h2>My listings</h2>
      <div class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card :for={listing <- @my_selling} listing={listing} />
      </div>
      <p :if={@my_selling == []} class="empty">
        You have no active listings. <a href={~p"/marketplace/sell"}>Sell an avatar</a>
      </p>
    </section>

    <section class="panel">
      <h2>My bids</h2>
      <div class="marketplace-listing-grid">
        <MarketplaceComponents.listing_card :for={listing <- @my_bidding} listing={listing} />
      </div>
      <p :if={@my_bidding == []} class="empty">You are not the high bidder on any live auctions.</p>
    </section>
    """
  end

  defp render_sell(assigns) do
    ~H"""
    <header class="marketplace-hero">
      <h1>Sell an avatar</h1>
      <p class="lead">Choose a collected avatar from your inventory and set a starting bid.</p>
    </header>

    <section class="panel">
      <p :if={@sellable == []} class="empty">
        You have no avatars ready to sell. Collect one in the <a href={~p"/forge"}>Forge</a> first.
      </p>

      <form :if={@sellable != []} phx-submit="create_listing" phx-change="sell_form" class="marketplace-sell-form">
        <label>
          Avatar
          <select name="collectibleId" required>
            <option
              :for={item <- @sellable}
              value={item["collectibleId"]}
              selected={item["collectibleId"] == @sell_collectible_id}
            >
              {item["title"]}
            </option>
          </select>
        </label>

        <label>
          Starting bid (credits)
          <input type="number" name="startPrice" min="1" value={@sell_price} required />
        </label>

        <label>
          Title (optional)
          <input type="text" name="title" placeholder="Shown on the listing card" />
        </label>

        <.button type="submit">List for auction</.button>
      </form>
    </section>
    """
  end

  @impl true
  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_tick", payload: payload}, socket) do
    {:noreply, GachaLiveSync.handle_rotation_tick(socket, payload)}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_changed", payload: %{banner: banner}}, socket) do
    {:noreply, assign(socket, :rotation_banner, banner)}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "pull_collected", payload: _payload}, socket) do
    {:noreply, socket}
  end

  @impl true
  def handle_info(:clear_pull_highlight, socket) do
    {:noreply, socket}
  end

  @impl true
  def handle_event("filter_category", %{"category" => category}, socket) do
    path =
      if category == "" do
        ~p"/marketplace"
      else
        ~p"/marketplace?category=#{category}"
      end

    {:noreply, socket |> assign(:category_filter, category) |> push_patch(to: path)}
  end

  def handle_event("sort", %{"sort" => sort}, socket) do
    path =
      case socket.assigns.live_action do
        :ending_soon -> ~p"/marketplace/ending-soon?sort=#{sort}"
        :character -> ~p"/marketplace/characters/#{socket.assigns.character["character"]["id"]}?sort=#{sort}"
        _ -> ~p"/marketplace?sort=#{sort}"
      end

    {:noreply, socket |> assign(:sort, sort) |> push_patch(to: path)}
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
       |> put_flash(:info, "Bid placed — you're the high bidder at #{parsed} credits")
       |> push_navigate(
         to:
           ~p"/marketplace/characters/#{listing["characterId"]}/listings/#{listing["id"]}"
       )}
    else
      {:error, :bid_too_low} ->
        {:noreply, put_flash(socket, :error, "Bid is below the minimum")}

      {:error, :insufficient_credits} ->
        {:noreply, put_flash(socket, :error, "Not enough credits for this bid")}

      {:error, :cannot_bid_on_own_auction} ->
        {:noreply, put_flash(socket, :error, "You cannot bid on your own listing")}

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

  defp format_category(category) do
    category |> String.replace("_", " ") |> String.capitalize()
  end

  defp sell_error(:not_owner), do: "You do not own this avatar"
  defp sell_error(:missing_avatar_image), do: "Avatar image is not ready yet"
  defp sell_error(:invalid_start_price), do: "Enter a valid starting bid"
  defp sell_error(_), do: "Could not create listing"

  defp nav_active_tab(:index), do: :browse
  defp nav_active_tab(action), do: action

  defp load_rotation_banner do
    case Gacha.rotation_banner() do
      {:ok, banner} -> banner
      _ -> nil
    end
  end
end
