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
          <a href="/collections" class="landing-nav-link">Collections</a>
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
        <a href="/collections" class="landing-pill">Collections</a>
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

  attr :authenticated, :boolean, default: false

  def landing_footer(assigns) do
    ~H"""
    <footer class="galx-footer">
      <div class="galx-footer-glow"></div>
      <div class="galx-footer-line"></div>

      <div class="galx-footer-container">
        <div class="galx-footer-banner">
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

  attr :page, :integer, required: true
  attr :total_pages, :integer, required: true
  attr :page_path, :any, required: true
  attr :id, :string, default: nil
  attr :class, :string, default: "collections-pagination"
  attr :aria_label, :string, default: "Pagination"
  attr :sibling_count, :integer, default: 1
  attr :boundary_count, :integer, default: 1
  attr :show_first_last, :boolean, default: false

  def pagination_nav(assigns) do
    assigns =
      assign(
        assigns,
        :items,
        AvatarBackendWeb.Landing.Pagination.page_items(
          assigns.page,
          assigns.total_pages,
          sibling_count: assigns.sibling_count,
          boundary_count: assigns.boundary_count
        )
      )

    ~H"""
    <nav :if={@total_pages > 1} id={@id} class={@class} aria-label={@aria_label}>
      <ul class="collections-pagination-list">
        <li :if={@show_first_last} class="collections-pagination-item collections-pagination-item--edge">
          <%= if @page > 1 do %>
            <a href={@page_path.(1)} class="collections-page-btn" aria-label="First page">
              « First
            </a>
          <% else %>
            <span class="collections-page-btn is-disabled" aria-disabled="true" aria-label="First page (unavailable)">
              « First
            </span>
          <% end %>
        </li>

        <li class="collections-pagination-item collections-pagination-item--control">
          <%= if @page > 1 do %>
            <a
              href={@page_path.(@page - 1)}
              class="collections-page-btn"
              aria-label={"Go to page #{@page - 1}"}
              rel="prev"
            >
              ← Previous
            </a>
          <% else %>
            <span class="collections-page-btn is-disabled" aria-disabled="true" aria-label="Previous page (unavailable)">
              ← Previous
            </span>
          <% end %>
        </li>

        <li class="collections-pagination-item collections-pagination-item--compact" aria-hidden="true">
          <span class="collections-page-compact">
            {@page} / {@total_pages}
          </span>
        </li>

        <%= for item <- @items do %>
          <%= case item do %>
            <% {:gap, from, to} -> %>
              <li class="collections-pagination-item collections-pagination-item--gap">
                <span class="collections-page-ellipsis" aria-label={"Pages #{from} through #{to}"}>
                  …
                </span>
              </li>
            <% {:page, num} -> %>
              <li class={[
                "collections-pagination-item",
                "collections-pagination-item--page",
                num == @page && "is-active"
              ]}>
                <%= if num == @page do %>
                  <span class="collections-page-num active" aria-current="page" aria-label={"Page #{num}"}>
                    {num}
                  </span>
                <% else %>
                  <a href={@page_path.(num)} class="collections-page-num" aria-label={"Go to page #{num}"}>
                    {num}
                  </a>
                <% end %>
              </li>
          <% end %>
        <% end %>

        <li class="collections-pagination-item collections-pagination-item--control">
          <%= if @page < @total_pages do %>
            <a
              href={@page_path.(@page + 1)}
              class="collections-page-btn"
              aria-label={"Go to page #{@page + 1}"}
              rel="next"
            >
              Next →
            </a>
          <% else %>
            <span class="collections-page-btn is-disabled" aria-disabled="true" aria-label="Next page (unavailable)">
              Next →
            </span>
          <% end %>
        </li>

        <li :if={@show_first_last} class="collections-pagination-item collections-pagination-item--edge">
          <%= if @page < @total_pages do %>
            <a
              href={@page_path.(@total_pages)}
              class="collections-page-btn"
              aria-label={"Last page, page #{@total_pages}"}
            >
              Last »
            </a>
          <% else %>
            <span class="collections-page-btn is-disabled" aria-disabled="true" aria-label="Last page (unavailable)">
              Last »
            </span>
          <% end %>
        </li>
      </ul>
    </nav>
    """
  end

  defp forge_href(true), do: "/forge"
  defp forge_href(false), do: "/login"
end
