defmodule AvatarBackendWeb.LandingComponents do
  @moduledoc false
  use Phoenix.Component

  alias AvatarBackendWeb.LegalComponents
  alias AvatarBackendWeb.AuthReturnTo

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
  attr :user_email, :string, default: nil
  attr :context, :atom, default: :default, values: [:default, :login]
  attr :sign_in_return_to, :string, default: nil

  def landing_header(assigns) do
    ~H"""
    <header class={["landing-header", @context == :login && "landing-header-login"]}>
      <div class="landing-shell landing-header-inner">
        <a href="/" class="landing-brand">
          <.galx_logo />
        </a>

        <nav class="landing-nav-desktop" aria-label="Main navigation">
          <a href="/collections" class="landing-nav-link">Collections</a>
          <a href="/marketplace" class="landing-nav-link">Marketplace</a>
          <a :if={@context != :login} href={forge_href(@authenticated)} class="landing-nav-link">Create</a>
        </nav>

        <div class="landing-header-actions">
          <%= cond do %>
            <% @authenticated -> %>
              <span :if={@user_email} class="landing-user-badge">{@user_email}</span>
              <a href="/forge" class="landing-btn-ghost">Open Forge</a>
              <button type="button" id="landing-sign-out" class="landing-btn-ghost landing-sign-out" phx-hook="SignOut">
                Sign out
              </button>
            <% @context == :login -> %>
              <a href="/" class="landing-btn-ghost landing-back-link">← Home</a>
            <% true -> %>
              <a href={sign_in_href(@sign_in_return_to)} class="landing-btn-ghost">Log In</a>
              <a href={sign_in_href(@sign_in_return_to)} class="landing-btn-primary">Get Started</a>
          <% end %>
        </div>
      </div>

      <nav class="landing-nav-mobile" aria-label="Mobile navigation">
        <a href="/collections" class="landing-pill">Collections</a>
        <a href="/marketplace" class="landing-pill">Marketplace</a>
        <a :if={@context != :login} href={forge_href(@authenticated)} class="landing-pill">Create</a>
        <%= cond do %>
          <% @authenticated -> %>
            <a href="/forge" class="landing-pill landing-pill-accent">Open Forge</a>
            <button type="button" id="landing-sign-out-mobile" class="landing-pill landing-sign-out" phx-hook="SignOut">
              Sign out
            </button>
          <% @context == :login -> %>
            <a href="/" class="landing-pill">← Home</a>
          <% true -> %>
            <a href={sign_in_href(@sign_in_return_to)} class="landing-pill">Log In</a>
            <a href={sign_in_href(@sign_in_return_to)} class="landing-pill landing-pill-accent">Get Started</a>
        <% end %>
      </nav>
    </header>
    """
  end

  attr :authenticated, :boolean, default: false
  attr :context, :atom, default: :default, values: [:default, :minimal]

  def landing_footer(assigns) do
    ~H"""
    <footer class={["galx-footer", @context == :minimal && "galx-footer-minimal"]}>
      <div :if={@context != :minimal} class="galx-footer-glow"></div>
      <div class="galx-footer-line"></div>

      <div class="galx-footer-container">
        <div :if={@context != :minimal} class="galx-footer-banner">
          <div class="galx-footer-banner-copy">
            <a href="/" class="galx-footer-logo-container">
              <.galx_logo show_tagline />
            </a>
            <div class="galx-footer-banner-badge">🎴 Pull · Trade · Collect</div>
            <p class="galx-footer-brand-desc">
              Pull sealed avatars from the featured gacha banner, then trade owned instances on the marketplace.
            </p>
          </div>
          <div class="galx-footer-banner-actions">
            <a href={forge_href(@authenticated)} class="galx-footer-btn-primary">
              {if @authenticated, do: "Open featured pack", else: "Sign in to pull"}
            </a>
            <a href="/marketplace" class="galx-footer-btn-secondary">Browse marketplace</a>
          </div>
        </div>

        <div class="galx-footer-bottom">
          <div class="galx-footer-bottom-info">
            <span class="galx-footer-bottom-info-brand">galx.ai</span>
            <span>© 2026 · Gacha forge and avatar marketplace</span>
          </div>
          <LegalComponents.footer_links />
        </div>
      </div>
    </footer>
    """
  end

  defp forge_href(true), do: "/forge"
  defp forge_href(false), do: sign_in_href(nil)
  defp sign_in_href(nil), do: AuthReturnTo.sign_in_href("/forge")
  defp sign_in_href(path) when is_binary(path), do: AuthReturnTo.sign_in_href(path)
end
