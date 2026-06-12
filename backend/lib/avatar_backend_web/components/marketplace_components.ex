defmodule AvatarBackendWeb.MarketplaceComponents do
  @moduledoc false
  use AvatarBackendWeb, :html

  alias AvatarBackend.Marketplace.Presenter
  alias AvatarBackendWeb.LegalComponents
  alias AvatarBackendWeb.Marketplace.CategoryNav

  attr :kicker, :string, default: "🏷️ MARKETPLACE"
  attr :title, :string, required: true
  attr :copy, :string, default: nil
  slot :inner_block

  def page_hero(assigns) do
    ~H"""
    <section class="marketplace-page-hero">
      <p class="landing-section-kicker">{@kicker}</p>
      <h1 class="landing-section-title">{@title}</h1>
      <p :if={@copy} class="landing-section-copy">{@copy}</p>
      <p :if={!@copy and @inner_block != []} class="landing-section-copy">
        {render_slot(@inner_block)}
      </p>
    </section>
    """
  end

  attr :sort, :string, default: "ending_soon"
  attr :class, :string, default: nil
  slot :inner_block, required: true

  def listing_grid(assigns) do
    ~H"""
    <div
      class={["marketplace-listing-grid", @class]}
      data-listing-grid
      data-listing-sort={@sort}
    >
      {render_slot(@inner_block)}
    </div>
    """
  end

  attr :listing, :map, required: true
  attr :class, :string, default: nil
  attr :suffix, :string, default: "main"

  def marketplace_countdown(assigns) do
    ~H"""
    <span
      :if={@listing["active"] and is_binary(@listing["endsAt"])}
      id={"marketplace-countdown-#{@listing["id"]}-#{@suffix}"}
      class={["marketplace-countdown", @class]}
      phx-hook="MarketplaceCountdown"
      data-ends-at={@listing["endsAt"]}
      data-starts-at={@listing["startsAt"]}
      data-ended-label="Ended"
      aria-live="polite"
    >
      <span
        id={"marketplace-countdown-face-#{@listing["id"]}-#{@suffix}"}
        data-countdown-face
        phx-update="ignore"
        class="marketplace-countdown-face"
      >
        {@listing["timeRemainingLabel"]}
      </span>
    </span>
    """
  end

  attr :active, :atom, required: true
  attr :signed_in, :boolean, default: false
  attr :ending_soon_count, :integer, default: 0
  attr :winning_count, :integer, default: 0
  attr :inventory_total, :integer, default: 0
  attr :sign_in_href, :string, default: "/login"

  def nav_tabs(assigns) do
    ~H"""
    <nav class="marketplace-tabs" aria-label="Marketplace sections">
      <div class="marketplace-tabs-scroll">
        <.tab_link label="Browse" to={~p"/marketplace"} active={@active == :browse} />
        <.tab_link
          :if={@signed_in}
          label="My activity"
          to={~p"/marketplace/my"}
          active={@active == :my}
          badge={@winning_count}
          badge_stat="winning_count"
        />
        <.tab_link
          :if={@signed_in}
          label="Sell"
          to={~p"/marketplace/sell"}
          active={@active == :sell}
        />
        <.tab_link :if={not @signed_in} label="Sign in" to={@sign_in_href} active={false} />
      </div>
    </nav>
    """
  end

  attr :label, :string, required: true
  attr :to, :string, required: true
  attr :active, :boolean, default: false
  attr :badge, :integer, default: 0
  attr :badge_stat, :string, default: nil

  defp tab_link(assigns) do
    ~H"""
    <a
      href={@to}
      class={["marketplace-tab", @active && "marketplace-tab-active"]}
      aria-current={if @active, do: "page", else: false}
    >
      {@label}
      <span
        :if={@badge_stat || @badge > 0}
        class="marketplace-tab-badge"
        data-marketplace-stat={@badge_stat}
        hidden={@badge == 0}
      >
        {@badge}
      </span>
    </a>
    """
  end

  def how_it_works(assigns) do
    ~H"""
    <details class="marketplace-how panel">
      <summary aria-labelledby="marketplace-how-title">
        <span id="marketplace-how-title">How the marketplace works</span>
      </summary>
      <ol class="marketplace-steps">
        <li>
          <strong>1. Collect in the Forge</strong>
          <span>Open packs — your avatar appears in <a href={~p"/forge/collection"} class="marketplace-link">My avatars</a> when the image is ready.</span>
        </li>
        <li>
          <strong>2. Sell or bid</strong>
          <span>List from My avatars, or browse collections and bid in credits before time runs out.</span>
        </li>
        <li>
          <strong>3. Win or sell</strong>
          <span>Highest bid wins. Outbid? Credits return instantly. Sold? Credits go to your balance.</span>
        </li>
        <li>
          <strong>4. Track everything</strong>
          <span>Wins land in My avatars and Purchases. Sales appear under Sales in My activity.</span>
        </li>
      </ol>
    </details>
    """
  end

  attr :sign_in_href, :string, default: "/login"

  def guest_banner(assigns) do
    ~H"""
    <div class="marketplace-guest-bar panel" role="region" aria-label="Sign in prompt">
      <p>
        <strong>Sign in to bid or sell.</strong>
        Collect avatars in the Forge, then list them or place bids with credits.
      </p>
      <a href={@sign_in_href} class="button">Sign in</a>
    </div>
    """
  end

  attr :signed_in, :boolean, default: false
  attr :inventory_summary, :map, default: nil
  attr :empty_marketplace, :boolean, default: false
  attr :ending_soon_count, :integer, default: 0
  attr :sign_in_href, :string, default: "/login"

  def marketplace_context_strip(assigns) do
    total = get_in(assigns.inventory_summary || %{}, ["total"]) || 0
    listed = get_in(assigns.inventory_summary || %{}, ["listed"]) || 0
    summary_label = get_in(assigns.inventory_summary || %{}, ["summaryLabel"])

    assigns =
      assigns
      |> assign(:inventory_total, total)
      |> assign(:inventory_listed, listed)
      |> assign(:summary_label, summary_label)

    ~H"""
    <div :if={show_context_strip?(assigns)} class="marketplace-context panel" role="status">
      <%= cond do %>
        <% @signed_in and @inventory_total > 0 -> %>
          <div class="marketplace-context-row">
            <div>
              <strong>Your inventory</strong>
              <p class="marketplace-context-meta">{@summary_label}</p>
            </div>
            <div class="marketplace-context-actions">
              <a href={~p"/forge/collection"} class="marketplace-link">My avatars</a>
              <a
                :if={@inventory_listed < @inventory_total}
                href={~p"/marketplace/sell"}
                class="marketplace-link"
              >
                Sell
              </a>
            </div>
          </div>
        <% @signed_in and @inventory_total == 0 -> %>
          <details class="marketplace-context-details">
            <summary>Your first avatar — start here</summary>
            <ol class="marketplace-context-steps">
              <li><a href={~p"/forge"}>Open a pack in the Forge</a></li>
              <li><a href={~p"/forge/collection"}>Wait for your image in My avatars</a></li>
              <li><a href={~p"/marketplace/sell"}>List for sale or browse and bid</a></li>
            </ol>
          </details>
        <% not @signed_in -> %>
          <p class="marketplace-context-guest">
            <strong>Sign in to bid or sell.</strong>
            Browse collections freely, or
            <a href={~p"/forge"} class="marketplace-link">collect in the Forge</a>
            first.
            <a href={@sign_in_href} class="marketplace-link">Sign in →</a>
          </p>
        <% @empty_marketplace -> %>
          <p class="marketplace-context-empty">
            No listings yet — collect an avatar in the
            <a href={~p"/forge"} class="marketplace-link">Forge</a>
            and be the first seller.
          </p>
      <% end %>
    </div>
    """
  end

  attr :active, :string, required: true
  attr :ending_soon_count, :integer, default: 0
  attr :recent_sales_count, :integer, default: 0
  attr :active_listings, :integer, default: 0
  attr :category, :string, default: ""
  attr :world, :string, default: "all"
  attr :query, :string, default: ""
  attr :view, :string, default: "all"
  attr :browse_sort, :string, default: "listings_desc"

  def index_feed_tabs(assigns) do
    ~H"""
    <nav class="marketplace-feed-tabs" aria-label="Marketplace browse feeds">
      <a
        href={browse_index_url(@category, @query, @view, @browse_sort, world: @world, feed: "collections")}
        class={["marketplace-feed-tab", @active == "collections" && "marketplace-feed-tab-active"]}
        aria-current={if @active == "collections", do: "page", else: false}
      >
        Collections
      </a>
      <a
        href={~p"/marketplace?feed=soon"}
        class={["marketplace-feed-tab", @active == "soon" && "marketplace-feed-tab-active"]}
        aria-current={if @active == "soon", do: "page", else: false}
      >
        Closing soon
        <span
          :if={@ending_soon_count > 0}
          class="marketplace-feed-tab-badge"
          data-marketplace-stat="ending_soon_count"
        >
          {@ending_soon_count}
        </span>
      </a>
      <a
        href={~p"/marketplace?feed=sales"}
        class={["marketplace-feed-tab", @active == "sales" && "marketplace-feed-tab-active"]}
        aria-current={if @active == "sales", do: "page", else: false}
      >
        Recent sales
        <span :if={@recent_sales_count > 0} class="marketplace-feed-tab-badge muted">
          {@recent_sales_count}
        </span>
      </a>
      <span :if={@active_listings > 0} class="marketplace-feed-tab-meta">
        {@active_listings} live {if @active_listings == 1, do: "listing", else: "listings"}
      </span>
    </nav>
    """
  end

  defp show_context_strip?(%{signed_in: true, inventory_total: total}) when total > 0, do: true
  defp show_context_strip?(%{signed_in: true}), do: true
  defp show_context_strip?(%{signed_in: false}), do: true
  defp show_context_strip?(%{empty_marketplace: true}), do: true
  defp show_context_strip?(_), do: false

  attr :ending_soon_count, :integer, default: 0

  def signed_in_getting_started(assigns) do
    ~H"""
    <nav class="marketplace-quick-start panel marketplace-signed-start" aria-label="Getting started">
      <p class="marketplace-quick-start-label">Your first avatar — start here</p>
      <ol class="marketplace-quick-start-steps">
        <li>
          <a href={~p"/forge"} class="marketplace-quick-start-step">
            <span class="marketplace-quick-start-num">1</span>
            <span>Open a pack in the Forge</span>
          </a>
        </li>
        <li>
          <a href={~p"/forge/collection"} class="marketplace-quick-start-step">
            <span class="marketplace-quick-start-num">2</span>
            <span>Wait for your image — it appears in My avatars</span>
          </a>
        </li>
        <li>
          <a href={~p"/marketplace/sell"} class="marketplace-quick-start-step">
            <span class="marketplace-quick-start-num">3</span>
            <span>List it for sale, or browse and bid on others</span>
          </a>
        </li>
        <li>
          <a
            href={if(@ending_soon_count > 0, do: ~p"/marketplace/ending-soon", else: ~p"/marketplace")}
            class="marketplace-quick-start-step"
          >
            <span class="marketplace-quick-start-num">4</span>
            <span>
              {if @ending_soon_count > 0,
                do: "Bid on #{@ending_soon_count} auctions closing soon",
                else: "Browse collections to find avatars"}
            </span>
          </a>
        </li>
      </ol>
    </nav>
    """
  end

  attr :ending_soon_count, :integer, default: 0
  attr :sign_in_href, :string, default: "/login"

  def guest_quick_start(assigns) do
    ~H"""
    <nav class="marketplace-quick-start panel" aria-label="Getting started">
      <p class="marketplace-quick-start-label">New here? Start in 3 steps</p>
      <ol class="marketplace-quick-start-steps">
        <li>
          <a href={~p"/forge"} class="marketplace-quick-start-step">
            <span class="marketplace-quick-start-num">1</span>
            <span>Collect an avatar in the Forge</span>
          </a>
        </li>
        <li>
          <a
            href={if(@ending_soon_count > 0, do: ~p"/marketplace/ending-soon", else: "#browse-collections")}
            class="marketplace-quick-start-step"
          >
            <span class="marketplace-quick-start-num">2</span>
            <span>
              {if @ending_soon_count > 0,
                do: "Check #{@ending_soon_count} auctions closing soon",
                else: "Browse a collection & open a listing"}
            </span>
          </a>
        </li>
        <li>
          <a href={@sign_in_href} class="marketplace-quick-start-step">
            <span class="marketplace-quick-start-num">3</span>
            <span>Sign in and place a bid in credits</span>
          </a>
        </li>
        <li>
          <a href={~p"/forge/collection"} class="marketplace-quick-start-step">
            <span class="marketplace-quick-start-num">4</span>
            <span>Won avatars appear in My avatars</span>
          </a>
        </li>
      </ol>
    </nav>
    """
  end

  def activity_journey_map(assigns) do
    ~H"""
    <nav class="marketplace-journey-map panel" aria-label="How marketplace activity fits together">
      <p class="marketplace-journey-label">Your marketplace journey</p>
      <ol class="marketplace-journey-steps">
        <li><a href={~p"/forge"}>Forge</a> <span aria-hidden="true">→</span></li>
        <li><a href={~p"/forge/collection"}>My avatars</a> <span aria-hidden="true">→</span></li>
        <li><a href={~p"/marketplace/sell"}>Sell</a> <span class="marketplace-journey-or">or</span> <a href={~p"/marketplace"}>Bid</a> <span aria-hidden="true">→</span></li>
        <li><a href={~p"/marketplace/my#purchases"}>Purchases</a> / <a href={~p"/marketplace/my#sales"}>Sales</a></li>
      </ol>
    </nav>
    """
  end

  attr :show_ending_soon, :boolean, default: false
  attr :show_browse, :boolean, default: true
  attr :show_sales, :boolean, default: false

  def index_section_nav(assigns) do
    ~H"""
    <nav class="marketplace-index-nav" aria-label="Jump to section">
      <a :if={@show_ending_soon} href="#closing-soon" class="marketplace-index-nav-link">Closing soon</a>
      <a :if={@show_browse} href="#browse-collections" class="marketplace-index-nav-link">Browse</a>
      <a :if={@show_sales} href={~p"/marketplace/recent-sales"} class="marketplace-index-nav-link">Recent sales</a>
    </nav>
    """
  end

  attr :query, :string, default: ""
  attr :category, :string, default: ""
  attr :world, :string, default: "all"
  attr :view, :string, default: "all"
  attr :browse_sort, :string, default: "listings_desc"

  def search_bar(assigns) do
    ~H"""
    <form class="marketplace-search" phx-change="search" phx-submit="search">
      <label class="marketplace-search-label">
        <span class="marketplace-sort-label">Search collections</span>
        <div class="marketplace-search-row">
          <input
            type="search"
            name="q"
            value={@query}
            placeholder="Search by character name…"
            autocomplete="off"
            phx-debounce="400"
            aria-label="Search collections by name"
          />
          <a
            :if={@query != ""}
            href={browse_index_url(@category, "", @view, @browse_sort, world: @world)}
            class="marketplace-search-clear"
            aria-label="Clear search"
          >
            Clear
          </a>
        </div>
      </label>
    </form>
    """
  end

  attr :category, :string, default: ""
  attr :world, :string, default: "all"
  attr :query, :string, default: ""
  attr :view, :string, default: "all"
  attr :browse_sort, :string, default: "listings_desc"

  def active_filters(assigns) do
    ~H"""
    <div
      :if={@world not in ["", "all"] or @category != "" or @query != "" or @view == "listings"}
      class="marketplace-active-filters"
      role="status"
    >
      <span class="marketplace-active-filters-label">Showing:</span>
      <a
        :if={@world not in ["", "all"] and @category == ""}
        href={browse_index_url("", @query, @view, @browse_sort, world: "all")}
        class="marketplace-filter-chip"
      >
        {CategoryNav.world_label(@world)} ×
      </a>
      <a
        :if={@category != ""}
        href={filter_clear_url(@category, @query, @view, @browse_sort, @world, :category)}
        class="marketplace-filter-chip"
      >
        {format_category(@category)} ×
      </a>
      <a
        :if={@query != ""}
        href={filter_clear_url(@category, @query, @view, @browse_sort, @world, :query)}
        class="marketplace-filter-chip"
      >
        “{@query}” ×
      </a>
      <a
        :if={@view == "listings"}
        href={browse_index_url(@category, @query, "all", @browse_sort, world: @world)}
        class="marketplace-filter-chip"
      >
        With listings only ×
      </a>
      <a
        :if={@category != "" or @query != "" or @view == "listings" or @world not in ["", "all"]}
        href={browse_index_url("", "", "all", @browse_sort, world: "all")}
        class="marketplace-link"
      >
        Clear all
      </a>
    </div>
    """
  end

  def footer_help(assigns) do
    ~H"""
    <footer class="marketplace-footer-help panel">
      <h2>Common questions</h2>
      <details class="marketplace-help-details">
        <summary>How do I place a bid?</summary>
        <p>Browse a collection, open a listing, sign in, and enter your bid in credits. You only pay if you win.</p>
      </details>
      <details class="marketplace-help-details">
        <summary>How do I sell an avatar?</summary>
        <p>Collect an avatar in the Forge first, then go to Sell an avatar and set a starting price.</p>
      </details>
      <details class="marketplace-help-details">
        <summary>What happens if I'm outbid?</summary>
        <p>Your credits return to your balance automatically. You can place a higher bid anytime before the timer ends.</p>
      </details>
      <details class="marketplace-help-details">
        <summary>Where do credits come from?</summary>
        <p>Credits are used to bid. Get more in the Forge when you open packs or purchase credit bundles.</p>
      </details>
      <details class="marketplace-help-details">
        <summary>How do I see what sold recently?</summary>
        <p>Visit Recent sales from the marketplace home to browse completed auctions and final prices across all collections.</p>
      </details>
      <LegalComponents.footer_links />
    </footer>
    """
  end

  attr :active, :atom, required: true
  attr :signed_in, :boolean, default: false
  attr :ending_soon_count, :integer, default: 0
  attr :winning_count, :integer, default: 0
  attr :inventory_total, :integer, default: 0
  attr :sign_in_href, :string, default: "/login"

  def mobile_nav(assigns) do
    ~H"""
    <nav class="marketplace-mobile-nav" aria-label="Marketplace quick navigation">
      <a href={~p"/marketplace"} class={["marketplace-mobile-nav-link", @active == :browse && "marketplace-mobile-nav-active"]}>
        <span class="marketplace-mobile-nav-icon" aria-hidden="true">▦</span>
        Browse
      </a>
      <a
        :if={@signed_in}
        href={~p"/marketplace/my"}
        class={["marketplace-mobile-nav-link", @active == :my && "marketplace-mobile-nav-active"]}
      >
        <span class="marketplace-mobile-nav-icon" aria-hidden="true">★</span>
        Activity
        <span
          class="marketplace-mobile-nav-badge"
          data-marketplace-stat="winning_count"
          hidden={@winning_count == 0}
        >
          {@winning_count}
        </span>
      </a>
      <a
        :if={@signed_in}
        href={~p"/marketplace/sell"}
        class={["marketplace-mobile-nav-link", @active == :sell && "marketplace-mobile-nav-active"]}
      >
        <span class="marketplace-mobile-nav-icon" aria-hidden="true">+</span>
        Sell
      </a>
      <a :if={not @signed_in} href={@sign_in_href} class="marketplace-mobile-nav-link">
        <span class="marketplace-mobile-nav-icon" aria-hidden="true">→</span>
        Sign in
      </a>
    </nav>
    """
  end

  attr :sign_in_href, :string, default: "/login"

  def marketplace_welcome(assigns) do
    ~H"""
    <div class="marketplace-welcome panel">
      <h2>Marketplace is just getting started</h2>
      <p>No avatars are listed yet — be the first seller, or collect one in the Forge and list it here.</p>
      <div class="marketplace-empty-actions">
        <a href={~p"/forge"} class="button">Open the Forge</a>
        <a href={@sign_in_href} class="marketplace-link">Sign in to sell</a>
      </div>
    </div>
    """
  end

  attr :sign_in_href, :string, default: "/login"

  def ending_soon_guest_cta(assigns) do
    ~H"""
    <div class="marketplace-guest-bar panel marketplace-collection-guest">
      <div>
        <strong>Ready to bid before time runs out?</strong>
        <p>Sign in to place bids with credits. Outbid? Your credits come back automatically.</p>
      </div>
      <a href={@sign_in_href} class="button">Sign in to bid</a>
    </div>
    """
  end

  attr :sign_in_href, :string, default: "/login"

  def recent_sales_guest_cta(assigns) do
    ~H"""
    <div class="marketplace-guest-bar panel marketplace-collection-guest">
      <div>
        <strong>Want to bid on live auctions?</strong>
        <p>Sign in to browse collections and place bids. Recent sales show what avatars have sold for.</p>
      </div>
      <a href={@sign_in_href} class="button">Sign in</a>
    </div>
    """
  end

  def activity_refresh_note(assigns) do
    ~H"""
    <p class="marketplace-refresh-note marketplace-activity-refresh" role="status">
      Your listings and bids refresh automatically every minute.
    </p>
    """
  end

  def ending_soon_refresh_note(assigns) do
    ~H"""
    <p class="marketplace-refresh-note" role="status">
      Listings refresh automatically every 45 seconds — timers and bids stay up to date.
    </p>
    """
  end

  def collection_refresh_note(assigns) do
    ~H"""
    <p class="marketplace-refresh-note" role="status">
      Listings refresh automatically every 45 seconds while you browse this collection.
    </p>
    """
  end

  def index_refresh_note(assigns) do
    ~H"""
    <p class="marketplace-refresh-note marketplace-index-refresh" role="status">
      Closing soon counts and listings refresh automatically every 90 seconds.
    </p>
    """
  end

  attr :ending_soon_count, :integer, default: 0
  attr :recent_sales_count, :integer, default: 0

  def browse_shortcuts(assigns) do
    ~H"""
    <div
      :if={@ending_soon_count > 0 or @recent_sales_count > 0}
      class="marketplace-browse-shortcuts"
      role="navigation"
      aria-label="Marketplace quick links"
    >
      <span class="marketplace-browse-shortcuts-label">Quick links:</span>
      <a
        :if={@ending_soon_count > 0}
        href={~p"/marketplace/ending-soon"}
        class="marketplace-chip marketplace-chip-urgent"
      >
        Closing soon ({@ending_soon_count})
      </a>
      <a
        :if={@recent_sales_count > 0}
        href={~p"/marketplace/recent-sales"}
        class="marketplace-chip"
      >
        Recent sales ({@recent_sales_count})
      </a>
    </div>
    """
  end

  def recent_sales_refresh_note(assigns) do
    ~H"""
    <p class="marketplace-refresh-note" role="status">
      Sales refresh automatically every 60 seconds.
    </p>
    """
  end

  attr :credits, :integer, default: nil

  def sell_credits_hint(assigns) do
    ~H"""
    <div :if={is_integer(@credits)} class="marketplace-sell-credits panel">
      <span class="marketplace-wallet-label">Your balance</span>
      <strong>{Presenter.credits_balance_label(@credits)}</strong>
      <a href={~p"/forge/credits"} class="marketplace-link">Get more credits →</a>
    </div>
    """
  end

  attr :character_name, :string, required: true
  attr :sign_in_href, :string, default: "/login"

  def collection_guest_cta(assigns) do
    ~H"""
    <div class="marketplace-guest-bar panel marketplace-collection-guest">
      <div>
        <strong>Want to bid on {@character_name} avatars?</strong>
        <p>Sign in to place bids with credits. Outbid? Your credits come back automatically.</p>
      </div>
      <a href={@sign_in_href} class="button">Sign in to bid</a>
    </div>
    """
  end

  def purchase_trust_strip(assigns) do
    ~H"""
    <ul class="marketplace-trust-strip" aria-label="How bidding works">
      <li>Credits held when you bid</li>
      <li>Refunded instantly if outbid</li>
      <li>Avatar moves to My avatars when you win</li>
    </ul>
    """
  end

  attr :credits, :integer, default: nil
  attr :signed_in, :boolean, default: false
  attr :ending_soon_count, :integer, default: 0

  def wallet_bar(assigns) do
    ~H"""
    <div class="marketplace-wallet-bar panel">
      <div class="marketplace-wallet-main">
        <div>
          <span class="marketplace-wallet-label">Credit balance</span>
          <strong class="marketplace-wallet-balance" data-marketplace-stat="credits">
            {if is_integer(@credits), do: Presenter.credits_balance_label(@credits), else: "Loading…"}
          </strong>
        </div>
        <div :if={@signed_in} class="marketplace-wallet-actions">
          <a href={~p"/forge/credits"} class="marketplace-wallet-action">Get credits</a>
          <a href={~p"/forge/collection"} class="marketplace-wallet-action">My avatars</a>
        </div>
      </div>
    </div>
    """
  end

  attr :count, :integer, required: true

  def urgency_banner(assigns) do
    ~H"""
    <a href={~p"/marketplace/ending-soon"} class="marketplace-urgency-banner panel">
      <span class="marketplace-urgency-icon" aria-hidden="true">⏱</span>
      <span>
        <strong>{@count} {if @count == 1, do: "auction", else: "auctions"} closing within the hour</strong>
        <span class="marketplace-urgency-sub">Place your bid before time runs out →</span>
      </span>
    </a>
    """
  end

  attr :selling_count, :integer, default: 0
  attr :winning_count, :integer, default: 0
  attr :sales_count, :integer, default: 0
  attr :purchases_count, :integer, default: 0
  attr :credits, :integer, default: nil
  attr :ending_soon_count, :integer, default: 0

  def activity_summary(assigns) do
    ~H"""
    <div class="marketplace-activity-summary">
      <a href={~p"/marketplace/my#selling"} class="marketplace-stat-card marketplace-stat-card-link">
        <span class="marketplace-stat-value">{@selling_count}</span>
        <span class="marketplace-stat-label">Selling →</span>
      </a>
      <a href={~p"/marketplace/my#winning"} class="marketplace-stat-card marketplace-stat-card-link">
        <span class="marketplace-stat-value">{@winning_count}</span>
        <span class="marketplace-stat-label">Winning →</span>
      </a>
      <a href={~p"/marketplace/my#purchases"} class="marketplace-stat-card marketplace-stat-card-link">
        <span class="marketplace-stat-value">{@purchases_count}</span>
        <span class="marketplace-stat-label">Purchases →</span>
      </a>
      <a href={~p"/marketplace/my#sales"} class="marketplace-stat-card marketplace-stat-card-link">
        <span class="marketplace-stat-value">{@sales_count}</span>
        <span class="marketplace-stat-label">Sales →</span>
      </a>
      <article :if={is_integer(@credits)} class="marketplace-stat-card">
        <span class="marketplace-stat-value">{@credits}</span>
        <span class="marketplace-stat-label">Credits available</span>
      </article>
      <a
        :if={@ending_soon_count > 0}
        href={~p"/marketplace/ending-soon"}
        class="marketplace-stat-card marketplace-stat-card-link marketplace-stat-card-urgent"
      >
        <span class="marketplace-stat-value">{@ending_soon_count}</span>
        <span class="marketplace-stat-label">Closing soon →</span>
      </a>
    </div>
    """
  end

  attr :active, :string, default: "all"
  attr :category, :string, default: ""
  attr :world, :string, default: "all"
  attr :query, :string, default: ""
  attr :browse_sort, :string, default: "listings_desc"

  def browse_scope_select(assigns) do
    ~H"""
    <label class="marketplace-sort marketplace-scope-select">
      <span class="marketplace-sort-label">Show</span>
      <select name="view" phx-change="browse_scope" aria-label="Filter collections by listings">
        <option value="all" selected={@active == "all"}>All collections</option>
        <option value="listings" selected={@active == "listings"}>With listings</option>
      </select>
    </label>
    """
  end

  attr :world, :string, required: true
  attr :category, :string, default: ""
  attr :query, :string, default: ""
  attr :view, :string, default: "all"
  attr :browse_sort, :string, default: "listings_desc"
  attr :world_tabs, :list, required: true

  def browse_world_nav(assigns) do
    ~H"""
    <nav class="marketplace-world-nav landing-sort-tabs" role="tablist" aria-label="Browse by world">
      <a
        :for={{id, label} <- @world_tabs}
        href={browse_index_url("", @query, @view, @browse_sort, world: id)}
        class={["landing-sort-tab", @world == id && "active"]}
        role="tab"
        aria-selected={@world == id}
      >
        {label}
      </a>
    </nav>
    """
  end

  attr :world, :string, required: true
  attr :category, :string, default: ""
  attr :query, :string, default: ""
  attr :view, :string, default: "all"
  attr :browse_sort, :string, default: "listings_desc"
  attr :category_tabs, :list, required: true

  def browse_category_nav(assigns) do
    ~H"""
    <nav
      :if={CategoryNav.show_category_tabs?(@world, @category_tabs)}
      class="marketplace-category-nav landing-style-tabs"
      role="tablist"
      aria-label="Browse by collection category"
    >
      <a
        href={browse_index_url("", @query, @view, @browse_sort, world: @world)}
        class={["landing-style-tab", @category == "" && "active"]}
        role="tab"
        aria-selected={@category == ""}
      >
        All in {CategoryNav.world_label(@world)}
      </a>
      <a
        :for={{id, label} <- @category_tabs}
        href={browse_index_url(id, @query, @view, @browse_sort, world: @world)}
        class={["landing-style-tab", @category == id && "active"]}
        role="tab"
        aria-selected={@category == id}
      >
        {label}
      </a>
    </nav>
    """
  end

  attr :options, :list, required: true
  attr :value, :string, required: true
  attr :event, :string, default: "sort"

  def browse_sort_select(assigns) do
    ~H"""
    <label class="marketplace-sort">
      <span class="marketplace-sort-label">Sort collections</span>
      <select name="browse_sort" phx-change={@event} aria-label="Sort collections">
        <option
          :for={{label, value} <- @options}
          value={value}
          selected={value == @value}
        >
          {label}
        </option>
      </select>
    </label>
    """
  end

  attr :characters, :list, default: []

  def explore_collections(assigns) do
    ~H"""
    <section :if={@characters != []} class="panel marketplace-explore">
      <div class="marketplace-section-head">
        <h2>Explore other collections</h2>
        <a href={~p"/marketplace"} class="marketplace-link">View all</a>
      </div>
      <div class="marketplace-character-grid">
        <.character_card :for={character <- @characters} character={character} />
      </div>
    </section>
    """
  end

  attr :label, :string, required: true
  attr :value, :integer, required: true
  attr :href, :string, default: nil

  def stat_card(assigns) do
    ~H"""
    <%= if @href do %>
      <a href={@href} class="marketplace-stat-card marketplace-stat-card-link">
        <span class="marketplace-stat-value">{@value}</span>
        <span class="marketplace-stat-label">{@label} →</span>
      </a>
    <% else %>
      <article class="marketplace-stat-card">
        <span class="marketplace-stat-value">{@value}</span>
        <span class="marketplace-stat-label">{@label}</span>
      </article>
    <% end %>
    """
  end

  attr :category, :string, default: ""
  attr :query, :string, default: ""
  attr :ending_soon_count, :integer, default: 0

  def empty_browse(assigns) do
    ~H"""
    <div class="marketplace-empty-state marketplace-empty-state-compact">
      <h3>No collections match</h3>
      <p>
        {cond do
          @query != "" -> "No characters match \"#{@query}\". Try a different search or clear filters."
          @category != "" -> "No characters in this category yet. Try All categories."
          true -> "No characters found. Check back after new packs drop in the Forge."
        end}
      </p>
      <div class="marketplace-empty-actions">
        <a :if={@ending_soon_count > 0} href={~p"/marketplace/ending-soon"} class="button">
          Closing soon ({@ending_soon_count})
        </a>
        <a href={~p"/marketplace"} class="marketplace-link">Clear filters</a>
      </div>
    </div>
    """
  end

  attr :selling_count, :integer, default: 0
  attr :winning_count, :integer, default: 0
  attr :sales_count, :integer, default: 0
  attr :purchases_count, :integer, default: 0
  attr :saved_count, :integer, default: 0

  def activity_jump_nav(assigns) do
    ~H"""
    <nav class="marketplace-activity-jump" aria-label="Jump to activity section">
      <a href="#winning" class="marketplace-activity-jump-link">
        Winning
        <span :if={@winning_count > 0} class="marketplace-activity-jump-badge">{@winning_count}</span>
      </a>
      <a href="#selling" class="marketplace-activity-jump-link">
        Selling
        <span :if={@selling_count > 0} class="marketplace-activity-jump-badge">{@selling_count}</span>
      </a>
      <a href="#saved" class="marketplace-activity-jump-link">
        Saved
        <span :if={@saved_count > 0} class="marketplace-activity-jump-badge">{@saved_count}</span>
      </a>
      <a href="#purchases" class="marketplace-activity-jump-link">
        Purchases
        <span :if={@purchases_count > 0} class="marketplace-activity-jump-badge">{@purchases_count}</span>
      </a>
      <a href="#sales" class="marketplace-activity-jump-link">
        Sales
        <span :if={@sales_count > 0} class="marketplace-activity-jump-badge">{@sales_count}</span>
      </a>
    </nav>
    """
  end

  def empty_ending_soon(assigns) do
    ~H"""
    <div class="marketplace-empty-state">
      <div class="marketplace-empty-icon" aria-hidden="true">⏱</div>
      <h3>Nothing closing soon</h3>
      <p>No auctions end within the next hour. Browse collections or check back later.</p>
      <div class="marketplace-empty-actions">
        <a href={~p"/marketplace"} class="button">Browse collections</a>
        <a href={~p"/marketplace/recent-sales"} class="marketplace-link">See recent sales</a>
      </div>
    </div>
    """
  end

  def collection_tip(assigns) do
    ~H"""
    <p class="marketplace-collection-tip" role="note">
      Tap any item to see full details and place a bid. Prices show the current high bid or starting price.
    </p>
    """
  end

  attr :segments, :list, required: true

  def breadcrumbs(assigns) do
    ~H"""
    <nav class="marketplace-breadcrumbs" aria-label="Breadcrumb">
      <ol>
        <li :for={{label, to} <- @segments}>
          <a :if={to} href={to}>{label}</a>
          <span :if={is_nil(to)} aria-current="page">{label}</span>
        </li>
      </ol>
    </nav>
    """
  end

  attr :character_id, :string, required: true
  attr :active_tab, :atom, required: true
  attr :for_sale_count, :integer, default: 0
  attr :sold_count, :integer, default: 0
  attr :sort, :string, default: "ending_soon"

  def collection_subnav(assigns) do
    ~H"""
    <nav class="marketplace-collection-subnav" aria-label="Collection sections">
      <.collection_tab_link
        label="For sale"
        to={collection_tab_url(@character_id, :for_sale, @sort)}
        active={@active_tab == :for_sale}
        count={@for_sale_count}
      />
      <.collection_tab_link
        label="Recently sold"
        to={collection_tab_url(@character_id, :sold, @sort)}
        active={@active_tab == :sold}
        count={@sold_count}
      />
      <.collection_tab_link
        label="About"
        to={collection_tab_url(@character_id, :about, @sort)}
        active={@active_tab == :about}
      />
    </nav>
    """
  end

  attr :label, :string, required: true
  attr :to, :string, required: true
  attr :active, :boolean, default: false
  attr :count, :integer, default: nil

  defp collection_tab_link(assigns) do
    ~H"""
    <a
      href={@to}
      class={["marketplace-collection-tab", @active && "marketplace-collection-tab-active"]}
      aria-current={if @active, do: "page", else: false}
    >
      {@label}
      <span :if={is_integer(@count)} class="marketplace-collection-tab-count">{@count}</span>
    </a>
    """
  end

  attr :character, :map, required: true
  attr :hub, :map, required: true
  attr :signed_in, :boolean, default: false
  attr :sort, :string, default: "ending_soon"
  attr :ending_soon_count, :integer, default: 0
  attr :sign_in_href, :string, default: "/login"

  def collection_hero(assigns) do
    assigns =
      assigns
      |> assign(:cover_url, collection_cover_url(assigns.hub, assigns.character))
      |> assign(:for_sale_count, assigns.hub["activeAuctions"] || 0)
      |> assign(:character_id, assigns.character["id"])

    ~H"""
    <header class="marketplace-collection-header">
      <div
        class="marketplace-collection-banner"
        style={if @cover_url, do: "--collection-banner-image: url(#{@cover_url})", else: nil}
      />

      <div class="marketplace-collection-header-body panel">
        <a href={~p"/marketplace"} class="marketplace-back-link">← All collections</a>

        <div class="marketplace-collection-hero">
          <div class="marketplace-collection-cover">
            <img
              :if={@cover_url}
              src={@cover_url}
              alt={"#{@character["name"]} collection preview"}
              loading="lazy"
            />
            <.portrait_placeholder
              :if={is_nil(@cover_url)}
              name={@character["name"]}
              category={@character["category"]}
              large
            />
          </div>

          <div class="marketplace-collection-meta">
            <div class="marketplace-collection-badges">
              <span class="marketplace-collection-badge">{format_category(@character["category"])}</span>
              <span class="marketplace-collection-badge marketplace-collection-badge-muted">
                {Presenter.items_for_sale_label(@for_sale_count)}
              </span>
            </div>
            <h1 class="marketplace-collection-title">{@character["name"]}</h1>
            <p class="marketplace-collection-lead">
              All {@character["name"]} avatars share one shop window. Sellers list here; buyers bid with credits until the timer runs out.
            </p>

            <dl class="marketplace-collection-stats">
              <div>
                <dt>For sale</dt>
                <dd>{@hub["listingsLabel"]}</dd>
              </div>
              <div>
                <dt>Total sold</dt>
                <dd>{@hub["salesLabel"]}</dd>
              </div>
              <div>
                <dt>Lowest price</dt>
                <dd>{@hub["floorPriceLabel"]}</dd>
              </div>
            </dl>

            <div class="marketplace-collection-actions">
              <a :if={@signed_in} href={~p"/marketplace/sell"} class="button">Sell an avatar</a>
              <a :if={not @signed_in} href={@sign_in_href} class="button">Sign in to sell</a>
              <a href={~p"/forge"} class="marketplace-link">Get avatars from the Forge →</a>
            </div>

            <div class="marketplace-collection-jumps" aria-label="Jump to section">
              <a href={collection_tab_url(@character_id, :for_sale, @sort)} class="marketplace-jump-pill">
                For sale
              </a>
              <a
                :if={@ending_soon_count > 0}
                href={collection_tab_url(@character_id, :for_sale, @sort, "ending_soon")}
                class="marketplace-jump-pill marketplace-jump-pill-urgent"
              >
                Closing soon ({@ending_soon_count})
              </a>
              <a href={collection_tab_url(@character_id, :sold, @sort)} class="marketplace-jump-pill">
                Recently sold
              </a>
              <a href={collection_tab_url(@character_id, :about, @sort)} class="marketplace-jump-pill">
                About
              </a>
            </div>
          </div>
        </div>
      </div>
    </header>
    """
  end

  attr :active_filter, :string, default: "all"
  attr :sort_options, :list, required: true
  attr :sort, :string, required: true
  attr :item_count, :integer, default: 0
  attr :show_filters, :boolean, default: true

  def collection_toolbar(assigns) do
    ~H"""
    <div class="marketplace-collection-toolbar">
      <div class="marketplace-collection-toolbar-left">
        <p class="marketplace-toolbar-count">{Presenter.items_for_sale_label(@item_count)}</p>
        <div :if={@show_filters} class="marketplace-toolbar-filters" role="group" aria-label="Filter listings">
          <button
            type="button"
            phx-click="filter_listings"
            phx-value-filter="all"
            class={["marketplace-chip", @active_filter == "all" && "marketplace-chip-active"]}
          >
            All
          </button>
          <button
            type="button"
            phx-click="filter_listings"
            phx-value-filter="ending_soon"
            class={["marketplace-chip", @active_filter == "ending_soon" && "marketplace-chip-active"]}
          >
            Closing soon
          </button>
        </div>
      </div>
      <.sort_select options={@sort_options} value={@sort} />
    </div>
    """
  end

  attr :character_name, :string, required: true

  attr :price_history, :list, default: []
  attr :floor_price, :integer, default: nil

  def collection_about(assigns) do
    ~H"""
    <section class="panel marketplace-collection-about">
      <h2>About this collection</h2>
      <p>
        This is the shared marketplace for <strong>one base character</strong>. Anyone who owns a collected
        {@character_name} avatar can list it here. Buyers bid with credits until the auction timer ends.
      </p>
      <details class="marketplace-help-details">
        <summary>How do auctions work?</summary>
        <ol class="marketplace-help-list">
          <li>Sellers choose a collected avatar and set a <strong>starting price</strong> in credits.</li>
          <li>Buyers place bids. Each new bid must be at least one credit higher than the last.</li>
          <li>When the timer hits zero, the highest bidder wins and receives the avatar.</li>
          <li>If nobody bids, the listing expires and returns to the seller.</li>
        </ol>
      </details>
      <details class="marketplace-help-details">
        <summary>What are credits?</summary>
        <p>
          Credits are the in-app currency used for bids. Your balance is shown when you sign in.
          If you are outbid, your credits are returned automatically.
        </p>
      </details>

      <.price_history_panel
        history={@price_history}
        floor_price={@floor_price}
        character_name={@character_name}
      />

      <div class="marketplace-empty-actions">
        <a href={~p"/marketplace"} class="marketplace-link">Browse all collections</a>
        <a href={~p"/forge"} class="marketplace-link">Get avatars from the Forge →</a>
      </div>
    </section>
    """
  end

  attr :history, :list, required: true
  attr :floor_price, :integer, default: nil
  attr :character_name, :string, required: true

  def price_history_panel(assigns) do
    ~H"""
    <section class="marketplace-price-history">
      <h3>Price history</h3>
      <p class="marketplace-price-history-lead">
        Floor and sale prices recorded when {@character_name} auctions settle.
        <span :if={is_integer(@floor_price)}>
          Current floor: {Presenter.floor_price_label(@floor_price)}.
        </span>
      </p>
      <table :if={@history != []} class="marketplace-price-history-table">
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Sale</th>
            <th scope="col">Floor after</th>
          </tr>
        </thead>
        <tbody>
          <tr :for={row <- @history}>
            <td>{row["soldAtLabel"]}</td>
            <td>{row["salePriceLabel"]}</td>
            <td>{row["floorPriceLabel"]}</td>
          </tr>
        </tbody>
      </table>
      <p :if={@history == []} class="marketplace-price-history-empty">
        No settled sales yet — history appears after the first auction sells.
      </p>
    </section>
    """
  end

  attr :signed_in, :boolean, default: false

  def subpage_footer(assigns) do
    ~H"""
    <nav class="marketplace-subpage-footer panel" aria-label="More marketplace pages">
      <a href={~p"/marketplace"} class="marketplace-subpage-footer-link">Browse</a>
      <a href={~p"/marketplace?feed=soon"} class="marketplace-subpage-footer-link">Closing soon</a>
      <a :if={@signed_in} href={~p"/marketplace/my"} class="marketplace-subpage-footer-link">My activity</a>
      <a href={~p"/legal/marketplace"} class="marketplace-subpage-footer-link">Rules</a>
    </nav>
    """
  end

  attr :count, :integer, default: 6

  def collection_skeleton(assigns) do
    ~H"""
    <div class="marketplace-collection-skeleton" aria-busy="true" aria-label="Loading collection">
      <div class="marketplace-skeleton marketplace-skeleton-breadcrumb" />
      <div class="marketplace-skeleton marketplace-skeleton-banner" />
      <div class="marketplace-collection-hero panel marketplace-collection-hero-skeleton">
        <div class="marketplace-skeleton marketplace-skeleton-cover" />
        <div class="marketplace-collection-meta">
          <div class="marketplace-skeleton marketplace-skeleton-eyebrow" />
          <div class="marketplace-skeleton marketplace-skeleton-title" />
          <div class="marketplace-skeleton marketplace-skeleton-line" />
          <div class="marketplace-collection-stats">
            <div :for={_ <- 1..3} class="marketplace-skeleton marketplace-skeleton-stat" />
          </div>
        </div>
      </div>
      <div class="marketplace-skeleton marketplace-skeleton-subnav" />
      <section class="panel">
        <div class="marketplace-section-head">
          <div class="marketplace-skeleton marketplace-skeleton-heading" />
          <div class="marketplace-skeleton marketplace-skeleton-select" />
        </div>
        <.listing_skeleton_grid count={@count} />
      </section>
    </div>
    """
  end

  attr :count, :integer, default: 6

  def listing_skeleton_grid(assigns) do
    ~H"""
    <div class="marketplace-listing-grid" aria-hidden="true">
      <article :for={_ <- 1..@count} class="marketplace-listing-card marketplace-listing-card-skeleton">
        <div class="marketplace-skeleton marketplace-skeleton-media" />
        <div class="marketplace-card-body">
          <div class="marketplace-skeleton marketplace-skeleton-eyebrow" />
          <div class="marketplace-skeleton marketplace-skeleton-card-title" />
          <div class="marketplace-skeleton marketplace-skeleton-line short" />
        </div>
      </article>
    </div>
    """
  end

  attr :title, :string, default: "Nothing for sale yet"
  attr :message, :string, required: true
  attr :signed_in, :boolean, default: false
  attr :sign_in_href, :string, default: "/login"

  def empty_listings(assigns) do
    ~H"""
    <div class="marketplace-empty-state">
      <div class="marketplace-empty-icon" aria-hidden="true">◇</div>
      <h3>{@title}</h3>
      <p>{@message}</p>
      <div class="marketplace-empty-actions">
        <a :if={@signed_in} href={~p"/marketplace/sell"} class="button">List an avatar</a>
        <a :if={@signed_in} href={~p"/forge/collection"} class="button marketplace-button-secondary">
          My avatars
        </a>
        <a :if={not @signed_in} href={@sign_in_href} class="button">Sign in to list</a>
        <a href={~p"/forge"} class="marketplace-link">Open packs in the Forge</a>
      </div>
    </div>
    """
  end

  attr :message, :string, required: true
  attr :show_actions, :boolean, default: false

  def empty_sales(assigns) do
    ~H"""
    <div class="marketplace-empty-state marketplace-empty-state-compact">
      <h3>No sales yet</h3>
      <p>{@message}</p>
      <div :if={@show_actions} class="marketplace-empty-actions">
        <a href={~p"/marketplace"} class="button">Browse collections</a>
        <a href={~p"/marketplace/ending-soon"} class="marketplace-link">Closing soon</a>
      </div>
    </div>
    """
  end

  attr :character, :map, required: true

  def character_card(assigns) do
    assigns =
      assign(assigns, :image_url, card_image_url(assigns.character))

    ~H"""
    <a
      href={~p"/marketplace/characters/#{@character["characterId"]}"}
      class="marketplace-character-card"
    >
      <div class="marketplace-card-media">
        <img
          :if={@image_url}
          src={@image_url}
          alt={@character["name"]}
          loading="lazy"
        />
        <.portrait_placeholder
          :if={is_nil(@image_url)}
          name={@character["name"]}
          category={@character["category"]}
        />
        <span :if={@character["activeAuctions"] > 0} class="marketplace-card-badge-live">
          {@character["activeAuctions"]} for sale
        </span>
        <span
          :if={Map.get(@character, "endingSoonCount", 0) > 0}
          class="marketplace-card-badge-soon"
        >
          {Presenter.ending_soon_count_label(@character["endingSoonCount"])}
        </span>
        <span :if={@character["activeAuctions"] == 0} class="marketplace-card-badge-empty">
          None listed yet
        </span>
      </div>
      <div class="marketplace-card-body">
        <p class="marketplace-card-eyebrow">{format_category(@character["category"])}</p>
        <h3 class="marketplace-card-title">{@character["name"]}</h3>
        <p class="marketplace-card-meta">{@character["listingsLabel"]}</p>
        <p class="marketplace-card-price">{@character["floorPriceLabel"]}</p>
        <span class="marketplace-card-cta">View collection →</span>
      </div>
    </a>
    """
  end

  attr :name, :string, required: true
  attr :category, :string, default: nil
  attr :large, :boolean, default: false

  defp portrait_placeholder(assigns) do
    ~H"""
    <div
      class={["marketplace-portrait-placeholder", @large && "marketplace-portrait-placeholder-large"]}
      aria-hidden="true"
    >
      <span class="marketplace-portrait-initials">{initials(@name)}</span>
      <span :if={@category} class="marketplace-portrait-category">{format_category(@category)}</span>
    </div>
    """
  end

  attr :listing, :map, required: true
  attr :character_id, :string, default: nil
  attr :variant, :string, default: "active"
  attr :show_collection, :boolean, default: false
  attr :show_seller_actions, :boolean, default: false
  attr :user_id, :string, default: nil

  def listing_card(assigns) do
    character_id = assigns.character_id || assigns.listing["characterId"]
    purchase? = assigns.variant == "purchase"
    sold? = assigns.variant in ["sold", "purchase"] or assigns.listing["status"] == "sold"
    winning? = assigns.variant == "winning"
    collection_name = assigns.listing["characterName"]
    can_cancel? =
      assigns.show_seller_actions and assigns.listing["status"] == "active" and
        (assigns.listing["bidCount"] || 0) == 0

    {bid_position, _} = Presenter.bid_position(assigns.user_id, assigns.listing)
    owner? = bid_position == :owner
    high_bidder? = winning? or bid_position == :winning

    assigns =
      assigns
      |> assign(:character_id, character_id)
      |> assign(:sold?, sold?)
      |> assign(:purchase?, purchase?)
      |> assign(:winning?, winning?)
      |> assign(:owner?, owner?)
      |> assign(:high_bidder?, high_bidder?)
      |> assign(:collection_name, collection_name)
      |> assign(:can_cancel?, can_cancel?)
      |> assign(:price_label, listing_price_label(assigns.listing, sold?))
      |> assign(
        :meta_label,
        if(purchase?,
          do: purchase_meta_label(assigns.listing),
          else: listing_meta_label(assigns.listing, sold?)
        )
      )
      |> assign(:cta_label, card_cta_label(assigns.listing, sold?, winning?, purchase?))

    ~H"""
    <article
      class={["marketplace-listing-card-wrap", @can_cancel? && "marketplace-listing-card-manage"]}
      data-listing-card={@listing["id"]}
      data-listing-bid={@listing["currentBid"] || 0}
    >
      <a
        href={
          ~p"/marketplace/characters/#{@character_id}/listings/#{@listing["id"]}"
        }
        class={[
          "marketplace-listing-card",
          @sold? && "marketplace-listing-card-sold",
          @high_bidder? && "marketplace-listing-card-winning",
          @owner? && "marketplace-listing-card-owner"
        ]}
      >
        <div class="marketplace-card-media">
          <img src={@listing["imageUrl"]} alt={@listing["title"]} loading="lazy" />
          <span :if={@owner? and not @sold?} class="marketplace-badge-owner">Your listing</span>
          <span :if={@high_bidder? and not @sold? and not @owner?} class="marketplace-badge-winning">High bidder</span>
          <span :if={@listing["endingSoon"] and not @sold?} class="marketplace-badge-ending">
          <.marketplace_countdown listing={@listing} suffix="card" />
        </span>
          <span :if={@sold? and @purchase?} class="marketplace-badge-sold">You won</span>
          <span :if={@sold? and not @purchase?} class="marketplace-badge-sold">Sold</span>
        </div>
        <div class="marketplace-card-body">
          <p class="marketplace-card-eyebrow">
            {if @show_collection and @collection_name,
              do: @collection_name,
              else: if(@sold?, do: "Recent sale", else: @listing["statusLabel"])}
          </p>
          <h3 class="marketplace-card-title">{@listing["title"]}</h3>
          <p class="marketplace-card-price" data-listing-price>{@price_label}</p>
          <p class="marketplace-card-meta" data-listing-meta>{@meta_label}</p>
          <span class="marketplace-card-cta" data-listing-cta>{@cta_label}</span>
        </div>
      </a>
      <button
        :if={@can_cancel?}
        type="button"
        class="marketplace-cancel-listing"
        phx-click="cancel_listing"
        phx-value-character-id={@character_id}
        phx-value-auction-id={@listing["id"]}
        data-confirm="Remove this listing? It hasn't received any bids yet."
      >
        Remove listing
      </button>
      <a
        :if={@purchase?}
        href={~p"/forge/collection"}
        class="marketplace-card-inventory-link"
      >
        Open in My avatars
      </a>
    </article>
    """
  end

  attr :character_id, :string, required: true
  attr :auction_id, :string, required: true
  attr :saved, :boolean, default: false

  def save_listing_button(assigns) do
    ~H"""
    <button
      type="button"
      phx-click="toggle_saved_listing"
      phx-value-character-id={@character_id}
      phx-value-auction-id={@auction_id}
      class={["marketplace-save-btn", @saved && "marketplace-save-btn-active"]}
      aria-pressed={@saved}
      title={if @saved, do: "Remove from saved listings", else: "Save listing to track in My activity"}
    >
      {if @saved, do: "★ Saved", else: "☆ Save"}
    </button>
    """
  end

  def saved_listings_tip(assigns) do
    ~H"""
    <p class="marketplace-collection-tip" role="note">
      Saved listings stay here until the auction ends. Check Closing soon for deals ending within the hour.
    </p>
    """
  end

  attr :listing, :map, required: true
  attr :character, :map, required: true
  attr :credits, :integer, default: nil
  attr :bid_amount, :integer, default: nil
  attr :can_bid, :boolean, default: false
  attr :own_listing, :boolean, default: false
  attr :signed_in, :boolean, default: false
  attr :user_id, :string, default: nil
  attr :related_listings, :list, default: []
  attr :listing_url, :string, default: nil
  attr :show_seller_cancel, :boolean, default: false
  attr :listing_saved, :boolean, default: false
  attr :sign_in_href, :string, default: "/login"

  def listing_detail(assigns) do
    status_class =
      cond do
        assigns.listing["status"] == "sold" -> "marketplace-status-sold"
        assigns.listing["endingSoon"] -> "marketplace-status-ending"
        assigns.listing["active"] -> "marketplace-status-live"
        true -> "marketplace-status-ended"
      end

    {bid_position, bid_position_label} =
      Presenter.bid_position(assigns.user_id, assigns.listing)

    bid_position_class =
      case bid_position do
        :winning -> "marketplace-bid-status-winning"
        :won -> "marketplace-bid-status-winning"
        :owner -> "marketplace-bid-status-owner"
        :sold_as_seller -> "marketplace-bid-status-owner"
        _ -> nil
      end

    won_listing? = bid_position == :won
    sold_as_seller? = bid_position == :sold_as_seller

    credits_warning =
      if assigns.can_bid and is_integer(assigns.credits) do
        Presenter.credits_shortage_label(assigns.credits, assigns.listing["minimumBid"])
      end

    increment = AvatarBackend.Marketplace.Auction.bid_increment()

    can_submit_bid =
      assigns.can_bid and is_nil(credits_warning)

    can_cancel? =
      assigns.show_seller_cancel and assigns.listing["status"] == "active" and
        (assigns.listing["bidCount"] || 0) == 0

    max_bid_hint =
      if assigns.can_bid and is_integer(assigns.credits) do
        Presenter.max_bid_hint(assigns.credits, assigns.listing["minimumBid"])
      end

    show_max_bid? =
      assigns.can_bid and is_integer(assigns.credits) and
        is_integer(assigns.listing["minimumBid"]) and
        assigns.credits > assigns.listing["minimumBid"]

    assigns =
      assigns
      |> assign(:status_class, status_class)
      |> assign(:bid_position, bid_position)
      |> assign(:bid_position_class, bid_position_class)
      |> assign(:bid_position_label, bid_position_label)
      |> assign(:credits_warning, credits_warning)
      |> assign(:max_bid_hint, max_bid_hint)
      |> assign(:show_max_bid?, show_max_bid?)
      |> assign(:bid_increment, increment)
      |> assign(:can_submit_bid, can_submit_bid)
      |> assign(:can_cancel?, can_cancel?)
      |> assign(:won_listing?, won_listing?)
      |> assign(:sold_as_seller?, sold_as_seller?)
      |> assign(:auction_progress, Presenter.auction_progress(assigns.listing))
      |> assign(:refresh_interval_label, refresh_interval_label(assigns.listing))

    ~H"""
    <section class="marketplace-detail panel">
      <div class="marketplace-detail-media">
        <img src={@listing["imageUrl"]} alt={@listing["title"]} />
        <span :if={@listing["endingSoon"]} class="marketplace-badge-ending">
          <.marketplace_countdown listing={@listing} suffix="badge" />
        </span>
      </div>

      <div class="marketplace-detail-body">
        <div class={["marketplace-status-banner", @status_class]}>{@listing["statusLabel"]}</div>
        <p
          :if={@bid_position_label}
          id={"marketplace-bid-status-#{@listing["id"]}"}
          class={["marketplace-bid-status", @bid_position_class]}
          data-listing-bid-status={@listing["id"]}
        >
          {@bid_position_label}
        </p>
        <p :if={@bid_position == :winning} class="marketplace-bid-hint marketplace-winning-hint">
          Stay ahead — place a higher bid if someone outbids you before the timer ends.
        </p>

        <p class="marketplace-card-eyebrow">
          <a href={~p"/marketplace/characters/#{@character["id"]}"} class="marketplace-link">
            ← Back to {@character["name"]} collection
          </a>
        </p>

        <div class="marketplace-detail-head">
          <h1>{@listing["title"]}</h1>
          <.save_listing_button
            :if={@signed_in and @listing["active"] and not @own_listing}
            character_id={@character["id"]}
            auction_id={@listing["id"]}
            saved={@listing_saved}
          />
        </div>
        <p :if={@listing["description"]} class="lead">{@listing["description"]}</p>

        <aside
          class="marketplace-purchase-box"
          data-marketplace-countdown-scope
          data-listing-detail={@listing["id"]}
        >
          <div id={"marketplace-listing-live-#{@listing["id"]}"}>
            <p class="marketplace-purchase-price" data-listing-price>
              {if @listing["status"] == "sold",
                do: Presenter.sold_price_label(@listing),
                else: @listing["priceLabel"]}
            </p>
            <p class="marketplace-purchase-meta" data-listing-meta>
              {purchase_meta_label(@listing)}
            </p>
          </div>
          <div :if={@listing["active"] and @auction_progress != nil} class="marketplace-timer-bar" aria-hidden="true">
            <span
              id={"marketplace-timer-progress-#{@listing["id"]}"}
              class="marketplace-timer-bar-fill"
              data-countdown-part="progress"
              phx-update="ignore"
              style={"transform: scaleX(#{@auction_progress})"}
            />
          </div>
          <p :if={@listing["active"]} class="marketplace-purchase-countdown">
            <strong>Time left:</strong>
            <.marketplace_countdown listing={@listing} suffix="purchase" class="marketplace-countdown-prominent" />
          </p>
          <p :if={@listing["active"]} class="marketplace-purchase-ends">
            {@listing["endsAtLabel"]}
          </p>
          <p :if={@listing["active"]} class="marketplace-refresh-note" role="status">
            Bids update live — page also refreshes every {@refresh_interval_label} as a fallback.
          </p>

          <.purchase_trust_strip :if={@listing["active"] and not @own_listing} />

          <form :if={@can_bid} phx-submit="place_bid" class="marketplace-bid-form">
            <p :if={@credits_warning} class="marketplace-bid-warning" role="alert">
              {@credits_warning}
              <a href={~p"/forge"} class="marketplace-link">Get credits →</a>
            </p>
            <p :if={not is_nil(@max_bid_hint) and is_nil(@credits_warning)} class="marketplace-bid-hint">
              {@max_bid_hint}
            </p>
            <label>
              Your bid (min {@listing["minimumBidLabel"] || @listing["minimumBid"]})
              <input
                id="bid-amount-input"
                type="number"
                name="amount"
                min={@listing["minimumBid"]}
                value={@bid_amount || @listing["minimumBid"]}
                required
              />
            </label>
            <div class="marketplace-bid-adjust" role="group" aria-label="Adjust bid amount">
              <button type="button" phx-click="adjust_bid" phx-value-delta={@bid_increment} class="marketplace-bid-adjust-btn">
                +{@bid_increment}
              </button>
              <button type="button" phx-click="adjust_bid" phx-value-delta={@bid_increment * 5} class="marketplace-bid-adjust-btn">
                +{@bid_increment * 5}
              </button>
              <button type="button" phx-click="adjust_bid" phx-value-reset="min" class="marketplace-bid-adjust-btn">
                Min bid
              </button>
              <button
                :if={@show_max_bid?}
                type="button"
                phx-click="set_bid_max"
                class="marketplace-bid-adjust-btn marketplace-bid-adjust-max"
              >
                Max ({@credits})
              </button>
            </div>
            <div class="marketplace-bid-actions">
              <.button type="submit" class="marketplace-bid-button" disabled={not @can_submit_bid} phx-disable-with="Placing bid…">
                {@listing["bidActionLabel"]}
              </.button>
              <button
                type="button"
                class="marketplace-quick-bid"
                phx-click="quick_bid"
                disabled={not @can_submit_bid}
                phx-disable-with="Placing bid…"
                data-listing-quick-bid
              >
                Bid {@listing["minimumBidLabel"] || @listing["minimumBid"]} now
              </button>
            </div>
            <p class="marketplace-bid-hint">
              You'll be charged only if you win. Outbid? Credits return to your balance instantly.
            </p>
          </form>

          <div :if={not @signed_in} class="marketplace-purchase-signin">
            <a href={@sign_in_href} class="button">Sign in to bid</a>
            <a href={~p"/forge"} class="marketplace-link">Get credits in the Forge →</a>
            <p class="marketplace-bid-hint">You need an account and credits to participate.</p>
          </div>

          <div :if={@own_listing and @listing["active"]} class="marketplace-purchase-signin">
            <a href={~p"/marketplace/my#selling"} class="button">Manage in My activity</a>
            <button
              :if={@can_cancel?}
              type="button"
              class="marketplace-cancel-listing"
              phx-click="cancel_listing"
              phx-value-character-id={@character["id"]}
              phx-value-auction-id={@listing["id"]}
              data-confirm="Remove this listing? It hasn't received any bids yet."
            >
              Remove listing
            </button>
            <p :if={( @listing["bidCount"] || 0) == 0} class="marketplace-bid-hint">
              No bids yet — you can remove this listing anytime.
            </p>
            <p :if={( @listing["bidCount"] || 0) > 0} class="marketplace-bid-hint">
              This listing has bids and cannot be removed.
            </p>
          </div>

          <div :if={@won_listing?} class="marketplace-purchase-signin marketplace-purchase-won">
            <p class="marketplace-bid-hint">
              Ownership transferred — this avatar is yours. Open My avatars to view or list it again.
            </p>
            <a href={~p"/forge/collection"} class="button">Open My avatars</a>
            <a href={~p"/marketplace/my#purchases"} class="marketplace-link">View in Purchases</a>
          </div>

          <div :if={@sold_as_seller?} class="marketplace-purchase-signin marketplace-purchase-sold">
            <p class="marketplace-bid-hint">
              Sale complete — {Presenter.sold_price_label(@listing)} credited to your balance.
            </p>
            <a href={~p"/marketplace/my#sales"} class="button">View in Sales</a>
            <a href={~p"/marketplace/sell"} class="marketplace-link">List another avatar</a>
          </div>

          <p :if={@own_listing and not @listing["active"] and not @sold_as_seller?} class="marketplace-purchase-note">
            This is your listing.
          </p>
          <p
            :if={@signed_in and not @listing["active"] and not @own_listing and not @won_listing?}
            class="marketplace-purchase-note"
          >
            This auction is closed and no longer accepting bids.
          </p>

          <div
            :if={not @listing["active"] and not @own_listing and not @won_listing? and not @sold_as_seller?}
            class="marketplace-closed-cta"
          >
            <a href={~p"/marketplace/characters/#{@character["id"]}"} class="button">
              Browse {@character["name"]} collection
            </a>
            <a
              :if={@listing["status"] == "sold"}
              href={~p"/marketplace/characters/#{@character["id"]}?tab=sold"}
              class="marketplace-link"
            >
              View sold in collection
            </a>
            <a href={~p"/marketplace/recent-sales"} class="marketplace-link">All recent sales</a>
            <a href={~p"/marketplace"} class="marketplace-link">All collections</a>
          </div>

          <details :if={@listing["active"] and not @own_listing} class="marketplace-help-details marketplace-purchase-help">
            <summary>What happens when I bid?</summary>
            <ol class="marketplace-help-list">
              <li>Your bid is held in credits until the auction ends or someone outbids you.</li>
              <li>If outbid, your credits return immediately — no action needed.</li>
              <li>If you win, the avatar moves to My avatars automatically.</li>
            </ol>
          </details>
        </aside>

        <dl class="marketplace-facts">
          <div>
            <dt>Collection</dt>
            <dd>
              <a href={~p"/marketplace/characters/#{@character["id"]}"} class="marketplace-link">
                {@character["name"]}
              </a>
            </dd>
          </div>
          <div>
            <dt>Starting price</dt>
            <dd>{Presenter.starting_price_fact(@listing)}</dd>
          </div>
          <div>
            <dt>High bid</dt>
            <dd>{Presenter.high_bid_fact(@listing)}</dd>
          </div>
          <div>
            <dt>Minimum next bid</dt>
            <dd>{@listing["minimumBidLabel"] || @listing["minimumBid"]}</dd>
          </div>
          <div>
            <dt>Time left</dt>
            <dd><.marketplace_countdown listing={@listing} suffix="facts" /></dd>
          </div>
          <div>
            <dt>Ends</dt>
            <dd>{@listing["endsAtLabel"]}</dd>
          </div>
          <div>
            <dt>Total bids</dt>
            <dd>{@listing["bidCount"]}</dd>
          </div>
          <div :if={is_integer(@credits)}>
            <dt>Your balance</dt>
            <dd>{Presenter.credits_balance_label(@credits)}</dd>
          </div>
        </dl>

        <div :if={@listing_url} class="marketplace-share">
          <label class="marketplace-share-label">
            Share this listing
            <div class="marketplace-share-row">
              <input
                id="listing-share-input"
                type="text"
                class="marketplace-share-input"
                readonly
                value={@listing_url}
                aria-label="Listing link"
              />
              <button
                type="button"
                class="marketplace-share-copy"
                onclick="const i=document.getElementById('listing-share-input');i.select();navigator.clipboard&&navigator.clipboard.writeText(i.value)"
              >
                Copy link
              </button>
            </div>
          </label>
          <p class="marketplace-field-hint">Send this link to friends or post it to attract buyers.</p>
        </div>

        <section :if={@related_listings != []} class="marketplace-related">
          <h2>More from this collection</h2>
          <div class="marketplace-listing-grid marketplace-related-grid">
            <.listing_card
              :for={listing <- @related_listings}
              listing={listing}
              character_id={@character["id"]}
              user_id={@user_id}
            />
          </div>
        </section>
      </div>
    </section>

    <div :if={@can_bid} class="marketplace-mobile-bid-bar" data-listing-mobile={@listing["id"]}>
      <div id={"marketplace-listing-mobile-#{@listing["id"]}"}>
        <strong data-listing-price>{@listing["priceLabel"]}</strong>
        <.marketplace_countdown listing={@listing} suffix="mobile" />
      </div>
      <button
        type="button"
        class="button"
        phx-click="quick_bid"
        disabled={not @can_submit_bid}
        phx-disable-with="…"
        data-listing-mobile-bid
      >
        Bid {@listing["minimumBidLabel"] || @listing["minimumBid"]}
      </button>
    </div>
    """
  end

  attr :item, :map, default: nil
  attr :start_price, :integer, default: nil

  def sell_preview(assigns) do
    ~H"""
    <div :if={@item} class="marketplace-sell-preview">
      <img src={@item["imageUrl"]} alt={@item["title"]} />
      <div>
        <p class="marketplace-card-eyebrow">{@item["characterName"]}</p>
        <p class="marketplace-card-title">{@item["title"]}</p>
        <p :if={is_integer(@start_price)} class="marketplace-sell-summary">
          {Presenter.sell_summary_label(@start_price)}
        </p>
      </div>
    </div>
    """
  end

  attr :price, :integer, default: 100
  attr :floor, :integer, default: nil

  def sell_price_chips(assigns) do
    ~H"""
    <div class="marketplace-price-chips" role="group" aria-label="Suggested starting prices">
      <span class="marketplace-price-chips-label">Popular starting prices:</span>
      <button
        :for={price <- [50, 100, 250, 500]}
        type="button"
        phx-click="set_sell_price"
        phx-value-price={price}
        class={["marketplace-chip", @price == price && "marketplace-chip-active"]}
      >
        {price} credits
      </button>
      <button
        :if={is_integer(@floor) and @floor > 0}
        type="button"
        phx-click="set_sell_floor"
        class={["marketplace-chip", @price == @floor && "marketplace-chip-active"]}
      >
        Match floor ({@floor})
      </button>
    </div>
    """
  end

  def winning_tip(assigns) do
    ~H"""
    <p class="marketplace-collection-tip" role="note">
      Live bids only — when an auction ends and you win, the avatar moves to
      <a href={~p"/marketplace/my#purchases"} class="marketplace-link">Purchases</a>
      and
      <a href={~p"/forge/collection"} class="marketplace-link">My avatars</a>.
      Check back before time runs out — someone may outbid you.
    </p>
    """
  end

  def purchases_tip(assigns) do
    ~H"""
    <p class="marketplace-collection-tip" role="note">
      Avatars you won at auction. They also appear in
      <a href={~p"/forge/collection"} class="marketplace-link">My avatars</a>
      — ready to equip, trade again, or keep in your inventory.
    </p>
    """
  end

  def sales_tip(assigns) do
    ~H"""
    <p class="marketplace-collection-tip" role="note">
      Completed sales from your listings. Credits were deposited when each auction settled.
      Active listings are under the Selling tab.
    </p>
    """
  end

  attr :summary_label, :string, default: nil
  attr :total, :integer, default: 0
  attr :listed, :integer, default: 0

  def inventory_quick_bar(assigns) do
    ~H"""
    <div :if={@total > 0} class="marketplace-inventory-bar panel">
      <div>
        <strong>Your inventory</strong>
        <p class="marketplace-inventory-bar-meta">{@summary_label}</p>
      </div>
      <div class="marketplace-inventory-bar-actions">
        <a href={~p"/forge/collection"} class="marketplace-wallet-action">My avatars</a>
        <a
          :if={@listed < @total}
          href={~p"/marketplace/sell"}
          class="marketplace-wallet-action marketplace-wallet-action-primary"
        >
          Sell
        </a>
      </div>
    </div>
    """
  end

  def selling_tip(assigns) do
    ~H"""
    <p class="marketplace-collection-tip" role="note">
      Listings with no bids yet can be removed anytime. Share your listing link to attract buyers.
    </p>
    """
  end

  attr :floor, :integer, required: true
  attr :price, :integer, default: nil

  def sell_floor_hint(assigns) do
    ~H"""
    <div class="marketplace-floor-hint panel">
      <p>
        Lowest listing in this collection: <strong>{Presenter.format_credits(@floor)}</strong>
      </p>
      <button
        :if={@price != @floor}
        type="button"
        class="marketplace-link-button"
        phx-click="set_sell_floor"
      >
        Match floor price
      </button>
    </div>
    """
  end

  attr :price, :integer, default: 100

  def sell_review_box(assigns) do
    ~H"""
    <div class="marketplace-sell-review panel">
      <h3>Listing summary</h3>
      <ul class="marketplace-sell-review-list">
        <li><strong>Starting price:</strong> {Presenter.format_credits(@price)}</li>
        <li><strong>Duration:</strong> {Presenter.auction_duration_label()}</li>
        <li><strong>When it ends:</strong> Highest bid wins automatically</li>
      </ul>
      <p class="marketplace-field-hint">You can remove the listing anytime before someone places the first bid.</p>
    </div>
    """
  end

  attr :options, :list, required: true
  attr :value, :string, required: true
  attr :name, :string, default: "sort"

  def sort_select(assigns) do
    ~H"""
    <label class="marketplace-sort">
      <span class="marketplace-sort-label">Sort</span>
      <select name={@name} phx-change="sort" aria-label="Sort listings">
        <option
          :for={{label, value} <- @options}
          value={value}
          selected={value == @value}
        >
          {label}
        </option>
      </select>
    </label>
    """
  end

  defp card_image_url(character) do
    character["previewImageUrl"] || character["portraitUrl"]
  end

  defp collection_cover_url(hub, character) do
    hub["previewImageUrl"] || character["portraitUrl"]
  end

  defp collection_tab_url(character_id, tab, sort, filter \\ "all") do
    AvatarBackendWeb.Marketplace.BrowseRoutes.character_path(character_id,
      tab: tab,
      sort: sort,
      filter: filter,
      page: 1
    )
  end

  defp listing_price_label(listing, true), do: Presenter.sold_price_label(listing)
  defp listing_price_label(listing, false), do: listing["priceLabel"]

  defp listing_meta_label(listing, true) do
    listing["soldAtLabel"] || "Recently sold"
  end

  defp listing_meta_label(listing, false) do
    "#{Presenter.bid_count_label(listing["bidCount"] || 0)} · #{listing["timeRemainingLabel"]}"
  end

  defp card_cta_label(_listing, true, _, true), do: "View auction details →"
  defp card_cta_label(_listing, true, _, _), do: "View sale"
  defp card_cta_label(_listing, _, true, _), do: "Increase bid →"
  defp card_cta_label(listing, _, _, _), do: listing["cardActionLabel"] || "View item"

  defp refresh_interval_label(%{"endingSoon" => true}), do: "15 seconds"
  defp refresh_interval_label(_), do: "30 seconds"

  defp purchase_meta_label(%{"status" => "sold"} = listing) do
    "#{Presenter.bid_count_label(listing["bidCount"] || 0)} · #{listing["soldAtLabel"] || "Recently sold"}"
  end

  defp purchase_meta_label(listing) do
    "#{Presenter.bid_count_label(listing["bidCount"] || 0)} · #{listing["timeRemainingLabel"]}"
  end

  defp initials(name) when is_binary(name) do
    name
    |> String.split(~r/\s+/, trim: true)
    |> Enum.take(2)
    |> Enum.map_join("", &String.first/1)
    |> String.upcase()
  end

  defp initials(_), do: "?"

  defp format_category(nil), do: "Unknown"
  defp format_category(category), do: category |> String.replace("_", " ") |> String.capitalize()

  defp filter_clear_url(_category, query, view, browse_sort, world, :category) do
    browse_index_url("", query, view, browse_sort, world: world)
  end

  defp filter_clear_url(category, _query, view, browse_sort, world, :query) do
    browse_index_url(category, "", view, browse_sort, world: world)
  end

  defp browse_index_url(category, query, view, browse_sort, opts) do
    feed = Keyword.get(opts, :feed, "collections")
    world = Keyword.get(opts, :world, "all")

    AvatarBackendWeb.Marketplace.BrowseRoutes.browse_path(
      live_action: :index,
      index_feed: feed,
      world: world,
      category: category,
      query: query,
      view: view,
      browse_sort: browse_sort,
      page: 1
    )
  end
end
