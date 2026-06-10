defmodule AvatarBackendWeb.LandingComponents do
  @moduledoc false
  use Phoenix.Component

  alias AvatarBackendWeb.LegalComponents

  attr :show_tagline, :boolean, default: false

  def galx_logo(assigns) do
    ~H"""
    <span class="galx-logo">
      <span class="galx-mark" aria-hidden="true">
        <span class="galx-mark-ring"></span>
        <span class="galx-mark-dot"></span>
        <span class="galx-mark-text">G<span class="galx-accent">x</span></span>
      </span>
      <span class="galx-wordmark">
        <span class="galx-name">Galx</span>
        <span :if={@show_tagline} class="galx-tagline">Persona Forge</span>
      </span>
    </span>
    """
  end

  attr :authenticated, :boolean, default: false

  def landing_header(assigns) do
    ~H"""
    <header class="landing-header">
      <div class="landing-shell landing-header-inner">
        <a href="/" class="landing-brand">
          <.galx_logo />
        </a>

        <nav class="landing-nav-desktop" aria-label="Main navigation">
          <a href="#showroom-grid" class="landing-nav-link">Discover</a>
          <a href={if @authenticated, do: "/forge", else: "/login"} class="landing-nav-link">Create</a>
        </nav>

        <div class="landing-header-actions">
          <%= if @authenticated do %>
            <a href="/forge" class="landing-btn-ghost">Open Forge</a>
          <% else %>
            <a href="/login" class="landing-btn-ghost">Log In</a>
            <a href="/login" class="landing-btn-primary">Get Started</a>
          <% end %>
        </div>
      </div>

      <nav class="landing-nav-mobile" aria-label="Mobile navigation">
        <a href="#showroom-grid" class="landing-pill">Discover</a>
        <a href={if @authenticated, do: "/forge", else: "/login"} class="landing-pill">Create</a>
        <%= if @authenticated do %>
          <a href="/forge" class="landing-pill landing-pill-accent">Open Forge</a>
        <% else %>
          <a href="/login" class="landing-pill">Log In</a>
          <a href="/login" class="landing-pill landing-pill-accent">Get Started</a>
        <% end %>
      </nav>
    </header>
    """
  end

  attr :art, :map, required: true

  def artwork_card(assigns) do
    ~H"""
    <article class="da-masonry-card">
      <img src={@art.image_url} alt={@art.prompt} class="da-masonry-card-image" referrerpolicy="no-referrer" />
      <div class="da-card-overlay">
        <div class="da-card-top">
          <span class="da-badge da-badge-featured">{("#" <> @art.style_category)}</span>
          <div class="da-card-stats">
            <button
              type="button"
              phx-click="like"
              phx-value-id={@art.id}
              class={["da-stat-btn", @art.has_liked && "liked"]}
            >
              ♥ <span>{@art.likes_count}</span>
            </button>
            <span class="da-stat-btn">💬 <span>{@art.comments_count}</span></span>
          </div>
        </div>

        <div class="da-card-bottom">
          <div class="da-creator">
            <img src={@art.creator_avatar} alt={@art.creator_name} class="da-creator-avatar" referrerpolicy="no-referrer" />
            <div>
              <p class="da-creator-name">{@art.creator_name}</p>
              <p class="da-creator-tier">{@art.creator_tier}</p>
            </div>
          </div>

          <p class="da-card-prompt">"{@art.prompt}"</p>

          <div class="da-card-actions">
            <button
              type="button"
              phx-click="copy_seed"
              phx-value-prompt={@art.prompt}
              class="da-btn-secondary"
            >
              Copy Seed
            </button>
          </div>
        </div>
      </div>
    </article>
    """
  end

  attr :authenticated, :boolean, default: false
  attr :subscribe_success, :boolean, default: false
  attr :subscribe_busy, :boolean, default: false

  def landing_footer(assigns) do
    ~H"""
    <footer class="galx-footer">
      <div class="galx-footer-glow"></div>
      <div class="galx-footer-line"></div>

      <div class="galx-footer-container">
        <div class="galx-footer-banner">
          <div>
            <div class="galx-footer-banner-badge">✦ Unconstrained Imagination</div>
            <h3 class="galx-footer-banner-title">Ready to forge your visual identity?</h3>
          </div>
          <div class="galx-footer-banner-actions">
            <a href={if @authenticated, do: "/forge", else: "/login"} class="galx-footer-btn-primary">
              Start Creating Free →
            </a>
          </div>
        </div>

        <div class="galx-footer-grid">
          <div class="galx-footer-col-brand">
            <a href="/" class="galx-footer-logo-container">
              <.galx_logo show_tagline />
            </a>
            <p class="galx-footer-brand-desc">
              A prompt-led persona studio for building consistent avatar identities, preserving useful seeds, and remixing visual systems with intention.
            </p>
          </div>

          <div class="galx-footer-col-nav">
            <div class="galx-footer-nav-inner">
              <div class="galx-footer-link-group">
                <h4 class="galx-footer-col-title">Create & Customize</h4>
                <ul class="galx-footer-links-list">
                  <li class="galx-footer-link-item">
                    <a href={if @authenticated, do: "/forge", else: "/login"}>
                      AI Creator Studio
                      <span class="galx-footer-link-sublabel">Create avatars from descriptions</span>
                    </a>
                  </li>
                  <li class="galx-footer-link-item">
                    <a href={if @authenticated, do: "/forge", else: "/login"}>
                      Gacha Forge
                      <span class="galx-footer-link-sublabel">Pull and collect character variations</span>
                    </a>
                  </li>
                </ul>
              </div>

              <div class="galx-footer-link-group">
                <h4 class="galx-footer-col-title">Community</h4>
                <ul class="galx-footer-links-list">
                  <li class="galx-footer-link-item">
                    <a href="#showroom-grid">
                      Community Showroom
                      <span class="galx-footer-link-sublabel">Browse featured community art</span>
                    </a>
                  </li>
                  <li class="galx-footer-link-item">
                    <a href="#showroom-grid">
                      Daily Showcases
                      <span class="galx-footer-link-sublabel">Featured highlight drop of the day</span>
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div class="galx-footer-col-news">
            <h4 class="galx-footer-col-title">Stay Inspired</h4>
            <p class="galx-footer-news-desc">
              Get the latest generative prompts, artist spotlights, and platform guides directly in your inbox.
            </p>
            <form phx-submit="subscribe" class="galx-footer-news-form">
              <div class="galx-footer-news-form-wrapper">
                <input
                  type="email"
                  name="email"
                  placeholder="Enter email address"
                  class="galx-footer-news-input"
                  required
                  disabled={@subscribe_success}
                />
                <button type="submit" class="galx-footer-news-btn" aria-label="Subscribe" disabled={@subscribe_busy}>
                  {if @subscribe_success, do: "✓", else: "→"}
                </button>
              </div>
              <p :if={@subscribe_success} class="galx-footer-news-success">✨ Welcome to the guild! Inbox linked.</p>
            </form>
          </div>
        </div>

        <div class="galx-footer-bottom">
          <div class="galx-footer-bottom-info">
            <span class="galx-footer-bottom-info-brand">galx.ai</span>
            <span>© 2026 • Made for global creators</span>
          </div>
          <LegalComponents.footer_links />
        </div>
      </div>
    </footer>
    """
  end
end
