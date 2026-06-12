defmodule AvatarBackendWeb.LandingLive do
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents

  alias AvatarBackend.{Gacha, Marketplace}
  alias AvatarBackendWeb.{AuthReturnTo, GachaComponents, GachaLiveSync, Landing.PreviewAvatars, LiveUiSync, MarketplaceLiveSync}

  @marketplace_overview_refresh_ms 90_000

  @impl true
  def mount(_params, _session, socket) do
    banner = load_rotation_banner()
    live_stats = Gacha.live_stats()
    recent_pulls = Gacha.recent_pulls(4)
    marketplace_overview = load_marketplace_overview()

    socket =
      socket
      |> GachaLiveSync.subscribe()
      |> assign(
       page_title: "galx.ai — Pull, Collect & Trade Avatar Collections",
       rotation_banner: banner,
       gacha_live_stats: live_stats,
       marketplace_overview: marketplace_overview,
       hero_character: hero_character(banner),
       recent_pulls: recent_pulls,
       recent_pulls_limit: 4,
       preview_avatars: PreviewAvatars.from_banner(banner),
       preview_category_tabs: PreviewAvatars.category_tabs(banner),
       preview_stock_tabs: PreviewAvatars.stock_tabs(),
       preview_category: "all",
       preview_stock: "all",
       preview_filtered: preview_filtered(banner, "all", "all"),
       visible_previews: preview_display(banner, "all", "all"),
       toast_message: nil
     )

    socket =
      if connected?(socket) do
        Process.send_after(self(), :refresh_marketplace_overview, @marketplace_overview_refresh_ms)
        MarketplaceLiveSync.subscribe_browse_feed(socket)
      else
        socket
      end

    {:ok, socket}
  end

  @impl true
  def handle_info(:refresh_marketplace_overview, socket) do
    if connected?(socket) do
      Process.send_after(self(), :refresh_marketplace_overview, @marketplace_overview_refresh_ms)
    end

    {:noreply, refresh_marketplace_overview(socket)}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{topic: "marketplace:browse", event: event}, socket)
      when event in ["listing_created", "settled", "cancelled"] do
    {:noreply, refresh_marketplace_overview(socket)}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "pull_collected", payload: payload}, socket) do
    socket = GachaLiveSync.handle_pull_collected(socket, payload)
    banner = socket.assigns.rotation_banner

    {:noreply,
     socket
     |> assign(:hero_character, hero_character(banner))
     |> refresh_previews(banner)}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_tick", payload: payload}, socket) do
    {:noreply, GachaLiveSync.handle_rotation_tick(socket, payload)}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_changed", payload: %{banner: banner}}, socket) do
    {:noreply,
     socket
     |> GachaLiveSync.handle_rotation_changed(%{banner: banner})
     |> assign(:hero_character, hero_character(banner))
     |> refresh_previews(banner)}
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="landing-page">
      <div class="landing-bg-radial"></div>
      <div class="landing-bg-grid"></div>

      <p :if={@toast_message} class="landing-toast" role="status">{@toast_message}</p>

      <.landing_header authenticated={@user_id != nil} user_email={@user_email} sign_in_return_to="/" />

      <section class="landing-hero landing-shell">
        <div class="landing-hero-grid">
          <div class="landing-hero-copy">
            <p class="landing-eyebrow">🎴 PULL · COLLECT · TRADE</p>
            <h1 class="landing-title">
              Limited avatar <span class="landing-title-accent">collections</span>, one open market.
            </h1>
            <p class="landing-lead">
              Open sealed packs from any available collection to mint character avatars into your inventory.
              Every pull belongs to a collection hub — browse live auctions, bid with credits, and list the avatars
              you've collected when you're ready to trade.
            </p>

            <div class="landing-hero-actions">
              <a href={if @user_id, do: "/forge", else: AuthReturnTo.sign_in_href("/forge")} class="landing-btn-primary">
                {if @user_id, do: "Open a pack", else: "Sign in to pull"}
              </a>
              <a href="/marketplace" class="landing-btn-ghost">Browse marketplace</a>
            </div>

            <div class="landing-stats">
              <div id="gacha-hero-stats" class="landing-stats-live" data-gacha-live-stats>
                <span>🟢 <span data-stat="featured_live">{@gacha_live_stats.featured_live}</span> Collections Available</span>
                <span>📦 <span data-stat="cards_remaining">{@gacha_live_stats.cards_remaining}</span> Cards in Pool</span>
                <span>🎴 <span data-stat="pulls_today">{@gacha_live_stats.pulls_today}</span> Pulls in 24h</span>
              </div>
              <span :if={@marketplace_overview["activeListings"] > 0}>
                🏷️ {@marketplace_overview["activeListings"]} Listings Open
              </span>
            </div>
          </div>

          <div class="landing-hero-card-wrap">
            <.hero_collection_card :if={@hero_character} character={@hero_character} />
            <.hero_collection_fallback :if={is_nil(@hero_character)} />
          </div>
        </div>
      </section>

      <GachaComponents.preview_banner
        :if={@rotation_banner}
        banner={@rotation_banner}
        avatars={@visible_previews}
        filtered_count={length(@preview_filtered)}
        display_limit={PreviewAvatars.display_limit()}
        category_tabs={@preview_category_tabs}
        stock_tabs={@preview_stock_tabs}
        selected_category={@preview_category}
        selected_stock={@preview_stock}
        stats={@gacha_live_stats}
        authenticated={@user_id != nil}
      />

      <div class="landing-shell">
        <GachaComponents.recent_pulls_feed
          pulls={@recent_pulls}
          feed_id="landing"
          title="Live pulls"
          subtitle="Recent opens from the Forge"
          limit={4}
          variant={:compact}
          cta_href={if @user_id, do: ~p"/forge", else: AuthReturnTo.sign_in_href("/forge")}
          cta_label={if @user_id, do: "Open packs →", else: "Sign in →"}
        />
      </div>

      <.landing_footer authenticated={@user_id != nil} />
    </div>
    """
  end

  @impl true
  def handle_event("set_preview_category", %{"category" => category}, socket) do
    {:noreply, refresh_preview_filters(socket, preview_category: category)}
  end

  def handle_event("set_preview_stock", %{"stock" => stock}, socket) do
    {:noreply, refresh_preview_filters(socket, preview_stock: stock)}
  end

  def handle_event("reset_preview_filters", _params, socket) do
    {:noreply, refresh_preview_filters(socket, preview_category: "all", preview_stock: "all")}
  end

  defp load_rotation_banner, do: LiveUiSync.unwrap_rotation_banner(Gacha.rotation_banner())

  defp refresh_preview_filters(socket, overrides) do
    socket = assign(socket, overrides)

    banner = socket.assigns.rotation_banner
    category = socket.assigns.preview_category
    stock = socket.assigns.preview_stock

    assign(socket,
      preview_filtered: preview_filtered(banner, category, stock),
      visible_previews: preview_display(banner, category, stock)
    )
  end

  defp refresh_previews(socket, banner) do
    avatars = PreviewAvatars.from_banner(banner)

    socket
    |> assign(
      rotation_banner: banner,
      preview_avatars: avatars,
      preview_category_tabs: PreviewAvatars.category_tabs(banner),
      preview_filtered:
        PreviewAvatars.filter(avatars, socket.assigns.preview_stock, socket.assigns.preview_category),
      visible_previews:
        PreviewAvatars.filter(avatars, socket.assigns.preview_stock, socket.assigns.preview_category)
        |> PreviewAvatars.for_display()
    )
  end

  defp preview_filtered(nil, _category, _stock), do: []

  defp preview_filtered(banner, category, stock) do
    banner
    |> PreviewAvatars.from_banner()
    |> PreviewAvatars.filter(stock, category)
  end

  defp preview_display(banner, category, stock) do
    banner
    |> preview_filtered(category, stock)
    |> PreviewAvatars.for_display()
  end

  defp load_marketplace_overview do
    case Marketplace.overview() do
      {:ok, overview} -> overview
      _ -> %{"activeListings" => 0}
    end
  end

  defp refresh_marketplace_overview(socket) do
    assign(socket, :marketplace_overview, load_marketplace_overview())
  end

  defp hero_character(nil), do: nil

  defp hero_character(%{characters: characters}) do
    characters
    |> Enum.find(&(not &1.exhausted))
    |> case do
      nil -> List.first(characters)
      character -> character
    end
  end

  attr :character, :map, required: true

  def hero_collection_card(assigns) do
    ~H"""
    <a href={~p"/marketplace/characters/#{@character.id}"} class="landing-hero-card landing-hero-card-link">
      <div class="landing-hero-image-wrap">
        <img
          src={@character.image_url}
          alt={"#{@character.name} collection portrait"}
          class="landing-hero-image"
        />
        <span class="landing-featured-badge">{hero_badge_label(@character)}</span>
      </div>
      <div class="landing-hero-card-body">
        <div class="landing-hero-card-top">
          <div>
            <p class="landing-hero-collection-name">{@character.name}</p>
            <p class="landing-hero-collection-meta">
              {format_category(@character.category)} · {@character.stock_label}
            </p>
          </div>
          <span class="landing-hero-stock">{@character.remaining}/{@character.capacity}</span>
        </div>
        <p class="landing-hero-collection-blurb">
          Open packs from the Forge or bid on avatars collectors have already listed in this hub.
        </p>
        <span class="landing-hero-card-cta">View collection →</span>
      </div>
    </a>
    """
  end

  def hero_collection_fallback(assigns) do
    ~H"""
    <a href={~p"/collections"} class="landing-hero-card landing-hero-card-link">
      <div class="landing-hero-card-body landing-hero-card-body-fallback">
        <p class="landing-hero-collection-name">Character collection hubs</p>
        <p class="landing-hero-collection-blurb">
          Every base character has a shared marketplace window. Browse live listings, track closing auctions,
          and see what avatars sold for across the community.
        </p>
        <span class="landing-hero-card-cta">Browse all collections →</span>
      </div>
    </a>
    """
  end

  defp hero_badge_label(%{exhausted: true}), do: "SOLD OUT"
  defp hero_badge_label(%{status_label: label}) when is_binary(label), do: String.upcase(label)
  defp hero_badge_label(_), do: "AVAILABLE"

  defp format_category(category) when is_binary(category) do
    category
    |> String.replace("_", " ")
    |> String.split()
    |> Enum.map_join(" ", &String.capitalize/1)
  end

  defp format_category(_), do: "Collection"

end
