defmodule AvatarBackendWeb.LandingLive do
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents

  alias AvatarBackend.Gacha
  alias AvatarBackendWeb.{GachaComponents, GachaLiveSync, Landing.Artworks}

  @style_tabs [
    {"all", "All Showcases 🌌"},
    {"cyberpunk", "Cyberpunk & Visors 🌆"},
    {"clay", "3D Clay Vinyls 🧸"},
    {"watercolor", "Watercolor Dream 🎨"},
    {"anime", "Vintage Anime 📺"},
    {"fantasy", "Epic Fantasy ⚔️"}
  ]

  @sort_tabs [
    {"hot", "Live Now"},
    {"daily", "Editor Picks"},
    {"undiscovered", "Fresh Seeds"},
    {"popular", "Most Popular"}
  ]

  @impl true
  def mount(_params, _session, socket) do
    artworks = Artworks.with_like_state(Artworks.all())
    banner = load_rotation_banner()
    live_stats = Gacha.live_stats()
    recent_pulls = Gacha.recent_pulls(8)

    {:ok,
     socket
     |> GachaLiveSync.subscribe()
     |> assign(
       page_title: "galx.ai — Prompt-Led Avatar Persona Studio",
       rotation_banner: banner,
       gacha_live_stats: live_stats,
       recent_pulls: recent_pulls,
       style_tabs: @style_tabs,
       sort_tabs: @sort_tabs,
       artworks: artworks,
       visible_artworks: Artworks.filter(artworks, "all", "", "hot"),
       selected_style: "all",
       sort_by: "hot",
       search_query: "",
       toast_message: nil,
       subscribe_success: false,
       subscribe_busy: false,
       hero_liked: true,
       hero_likes: 245
     )}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "pull_collected", payload: payload}, socket) do
    {:noreply, GachaLiveSync.handle_pull_collected(socket, payload)}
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
     |> assign(:gacha_live_stats, Gacha.live_stats())}
  end

  @impl true
  def handle_info(:clear_pull_highlight, socket) do
    {:noreply, GachaLiveSync.clear_highlight(socket)}
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="landing-page">
      <div class="landing-bg-radial"></div>
      <div class="landing-bg-grid"></div>

      <p :if={@toast_message} class="landing-toast" role="status">{@toast_message}</p>

      <.landing_header authenticated={@user_id != nil} />

      <section class="landing-hero landing-shell">
        <div class="landing-hero-grid">
          <div class="landing-hero-copy">
            <p class="landing-eyebrow">🔥 PROMPT-TO-PERSONA CREATIVE STUDIO</p>
            <h1 class="landing-title">
              Shape a visual <span class="landing-title-accent">identity system</span> from a single seed.
            </h1>
            <p class="landing-lead">
              galx turns loose character ideas into reusable persona blueprints. Draft a prompt, study how other creators build style, remix the visual DNA, then refine the result into an avatar that carries a consistent mood, material language, and narrative presence.
            </p>

            <div class="landing-stats">
              <span>🟢 {@gacha_live_stats.featured_live} Featured Cases Live</span>
              <span>📦 {@gacha_live_stats.cards_remaining} Cards Remaining</span>
              <span>🎴 {@gacha_live_stats.pulls_today} Pulls in 24h</span>
            </div>
          </div>

          <div class="landing-hero-card-wrap">
            <article class="landing-hero-card">
              <div class="landing-hero-image-wrap">
                <img
                  src="https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=400&h=400&fit=crop"
                  alt="Featured hero artwork"
                  class="landing-hero-image"
                  referrerpolicy="no-referrer"
                />
                <span class="landing-featured-badge">🏆 FEATURED SEED</span>
              </div>
              <div class="landing-hero-card-body">
                <div class="landing-hero-card-top">
                  <div class="da-creator">
                    <img
                      src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop"
                      alt="@neon_dreamer"
                      class="da-creator-avatar da-creator-avatar-ring"
                      referrerpolicy="no-referrer"
                    />
                    <div>
                      <p class="da-creator-name">@neon_dreamer</p>
                      <p class="da-creator-tier">CREATOR GUILD LEADER</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    phx-click="hero_like"
                    class={["da-stat-btn", @hero_liked && "liked"]}
                  >
                    ♥ <span>{@hero_likes}</span>
                  </button>
                </div>
                <p class="da-card-prompt">
                  "A classic 1980s retro anime manga print illustration, stylish cyberpunk ranger wearing huge glowing visor, high contrast dithered pixel shading"
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <GachaComponents.banner_teaser
        :if={@rotation_banner}
        banner={@rotation_banner}
        authenticated={@user_id != nil}
      />

      <div :if={@rotation_banner} class="landing-shell">
        <GachaComponents.live_stats_strip stats={@gacha_live_stats} />
      </div>

      <div class="landing-shell">
        <GachaComponents.recent_pulls_feed
          pulls={@recent_pulls}
          highlight_pull_id={@highlight_pull_id}
          title="Live pull feed"
          subtitle="See what the community is opening from the featured banner right now."
        />
      </div>

      <section id="showroom-grid" class="landing-showroom landing-shell">
        <div class="landing-showroom-header">
          <div>
            <p class="landing-section-kicker">🧭 COMMUNITY PERSONA INDEX</p>
            <h2 class="landing-section-title">Persona Studies</h2>
            <p class="landing-section-copy">
              Each piece is a working study in pose, palette, materials, and atmosphere. Browse the index, copy the prompt logic, and carry the strongest ideas into your own forge without starting from a blank canvas.
            </p>
          </div>

          <div class="landing-search-wrap">
            <input
              type="search"
              name="search"
              value={@search_query}
              phx-change="search"
              phx-debounce="200"
              placeholder="Search style, creator, or prompt..."
              class="landing-search-input"
            />
          </div>
        </div>

        <div class="landing-sort-tabs">
          <button
            :for={{id, label} <- @sort_tabs}
            type="button"
            phx-click="set_sort"
            phx-value-sort={id}
            class={["landing-sort-tab", @sort_by == id && "active"]}
          >
            {label}
          </button>
        </div>

        <div class="landing-style-tabs">
          <button
            :for={{id, label} <- @style_tabs}
            type="button"
            phx-click="set_style"
            phx-value-style={id}
            class={["landing-style-tab", @selected_style == id && "active"]}
          >
            {label}
          </button>
        </div>

        <%= if @visible_artworks == [] do %>
          <div class="landing-empty">
            <div class="landing-empty-icon">🌌</div>
            <h3>No Studies Found</h3>
            <p>Try a material, mood, creator handle, or visual motif from the persona you want to build.</p>
            <button type="button" phx-click="reset_filters" class="landing-reset-btn">Reset Persona Index</button>
          </div>
        <% else %>
          <div class="da-masonry-grid">
            <.artwork_card :for={art <- @visible_artworks} art={art} />
          </div>
        <% end %>
      </section>

      <.landing_footer
        authenticated={@user_id != nil}
        subscribe_success={@subscribe_success}
        subscribe_busy={@subscribe_busy}
      />
    </div>
    """
  end

  @impl true
  def handle_event("search", %{"search" => query}, socket) do
    {:noreply, refresh_visible(socket, search_query: query)}
  end

  def handle_event("set_style", %{"style" => style}, socket) do
    {:noreply, refresh_visible(socket, selected_style: style)}
  end

  def handle_event("set_sort", %{"sort" => sort}, socket) do
    {:noreply, refresh_visible(socket, sort_by: sort)}
  end

  def handle_event("reset_filters", _params, socket) do
    {:noreply,
     refresh_visible(socket, selected_style: "all", sort_by: "hot", search_query: "")}
  end

  def handle_event("like", %{"id" => id}, socket) do
    artworks = Artworks.toggle_like(socket.assigns.artworks, id)
    {:noreply, refresh_visible(socket, artworks: artworks)}
  end

  def handle_event("hero_like", _params, socket) do
    liked? = socket.assigns.hero_liked
    delta = if liked?, do: -1, else: 1

    {:noreply,
     assign(socket,
       hero_liked: !liked?,
       hero_likes: socket.assigns.hero_likes + delta
     )}
  end

  def handle_event("copy_seed", %{"prompt" => prompt}, socket) do
    {:noreply,
     socket
     |> push_event("copy_text", %{text: prompt})
     |> assign(toast_message: "📋 Prompt seed copied to your clipboard.")}
  end

  def handle_event("subscribe", %{"email" => email}, socket) when byte_size(email) > 0 do
    {:noreply,
     assign(socket,
       subscribe_busy: false,
       subscribe_success: true,
       toast_message: "✨ Welcome to the guild! Inbox linked."
     )}
  end

  defp load_rotation_banner do
    case Gacha.rotation_banner() do
      {:ok, banner} -> banner
      _ -> nil
    end
  end

  defp refresh_visible(socket, overrides) do
    socket = assign(socket, overrides)

    assign(socket,
      :visible_artworks,
      Artworks.filter(
        socket.assigns.artworks,
        socket.assigns.selected_style,
        socket.assigns.search_query,
        socket.assigns.sort_by
      )
    )
  end

end
