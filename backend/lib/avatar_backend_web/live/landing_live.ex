defmodule AvatarBackendWeb.LandingLive do
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents

  alias AvatarBackend.Gacha
  alias AvatarBackendWeb.{GachaComponents, GachaLiveSync, Landing.PreviewAvatars}

  @impl true
  def mount(_params, _session, socket) do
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
       preview_avatars: PreviewAvatars.from_banner(banner),
       preview_category_tabs: PreviewAvatars.category_tabs(banner),
       preview_rotation_tabs: PreviewAvatars.rotation_tabs(),
       preview_category: "all",
       preview_rotation: "live",
       visible_previews: preview_visible(banner, "all", "live"),
       toast_message: nil,
       hero_liked: true,
       hero_likes: 245
     )}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "pull_collected", payload: payload}, socket) do
    {:noreply, GachaLiveSync.handle_pull_collected(socket, payload)}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_changed", payload: %{banner: banner}}, socket) do
    {:noreply,
     socket
     |> GachaLiveSync.handle_rotation_changed(%{banner: banner})
     |> assign(:gacha_live_stats, Gacha.live_stats())
     |> refresh_previews(banner)}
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

            <div
              id="gacha-hero-stats"
              class="landing-stats"
              phx-hook="GachaLiveStats"
              data-gacha-live-stats
            >
              <span>🟢 <span data-stat="featured_live">{@gacha_live_stats.featured_live}</span> Featured Cases Live</span>
              <span>📦 <span data-stat="cards_remaining">{@gacha_live_stats.cards_remaining}</span> Cards Remaining</span>
              <span>🎴 <span data-stat="pulls_today">{@gacha_live_stats.pulls_today}</span> Pulls in 24h</span>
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

      <GachaComponents.preview_banner
        :if={@rotation_banner}
        banner={@rotation_banner}
        avatars={@visible_previews}
        category_tabs={@preview_category_tabs}
        rotation_tabs={@preview_rotation_tabs}
        selected_category={@preview_category}
        selected_rotation={@preview_rotation}
        stats={@gacha_live_stats}
        authenticated={@user_id != nil}
      />

      <div class="landing-shell">
        <GachaComponents.recent_pulls_feed
          pulls={@recent_pulls}
          feed_id="landing"
          title="Live pull feed"
          subtitle="See what the community is opening from the featured banner right now."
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

  def handle_event("set_preview_rotation", %{"rotation" => rotation}, socket) do
    {:noreply, refresh_preview_filters(socket, preview_rotation: rotation)}
  end

  def handle_event("reset_preview_filters", _params, socket) do
    {:noreply, refresh_preview_filters(socket, preview_category: "all", preview_rotation: "live")}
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

  defp load_rotation_banner do
    case Gacha.rotation_banner() do
      {:ok, banner} -> banner
      _ -> nil
    end
  end

  defp refresh_preview_filters(socket, overrides) do
    socket = assign(socket, overrides)

    assign(socket,
      :visible_previews,
      preview_visible(
        socket.assigns.rotation_banner,
        socket.assigns.preview_category,
        socket.assigns.preview_rotation
      )
    )
  end

  defp refresh_previews(socket, banner) do
    avatars = PreviewAvatars.from_banner(banner)

    socket
    |> assign(
      rotation_banner: banner,
      preview_avatars: avatars,
      preview_category_tabs: PreviewAvatars.category_tabs(banner),
      visible_previews:
        PreviewAvatars.filter(avatars, socket.assigns.preview_rotation, socket.assigns.preview_category)
    )
  end

  defp preview_visible(nil, _category, _rotation), do: []

  defp preview_visible(banner, category, rotation) do
    banner
    |> PreviewAvatars.from_banner()
    |> PreviewAvatars.filter(rotation, category)
  end

end
