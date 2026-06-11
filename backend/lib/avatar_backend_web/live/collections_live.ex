defmodule AvatarBackendWeb.CollectionsLive do
  @moduledoc false
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents

  alias AvatarBackend.Gacha
  alias AvatarBackendWeb.Landing.{CollectionsRoutes, PreviewAvatars}
  alias AvatarBackendWeb.{GachaLiveSync, LiveUiSync}

  @impl true
  def mount(_params, _session, socket) do
    banner = load_banner()

    {:ok,
     socket
     |> GachaLiveSync.subscribe()
     |> assign(
       page_title: "All Collections · Galx",
       rotation_banner: banner,
       stock: "all",
       category: "all",
       page: 1,
       stock_tabs: PreviewAvatars.stock_tabs(),
       category_tabs: PreviewAvatars.category_tabs(banner),
       filtered_collections: [],
       page_collections: [],
       pagination: %{page: 1, per_page: PreviewAvatars.per_page(), total: 0, total_pages: 1},
       canonical_path: "/collections"
     )}
  end

  @impl true
  def handle_params(params, _uri, socket) do
    banner = socket.assigns.rotation_banner
    filters = CollectionsRoutes.parse(params, banner)

    if CollectionsRoutes.legacy_query?(params) do
      {:noreply, push_patch(socket, to: CollectionsRoutes.to_path(filters.stock, filters.category, filters.page))}
    else
      canonical = CollectionsRoutes.to_path(filters.stock, filters.category, filters.page)

      {:noreply,
       socket
       |> assign(filters)
       |> assign(:canonical_path, canonical)
       |> assign(:page_title, CollectionsRoutes.page_title(filters.stock, filters.category, banner) <> " · Galx")
       |> refresh_collections()}
    end
  end

  @impl true
  def handle_event("set_stock", %{"stock" => stock}, socket) do
    {:noreply,
     push_patch(socket,
       to: CollectionsRoutes.to_path(stock, socket.assigns.category, 1)
     )}
  end

  def handle_event("set_category", %{"category" => category}, socket) do
    {:noreply,
     push_patch(socket,
       to: CollectionsRoutes.to_path(socket.assigns.stock, category, 1)
     )}
  end

  def handle_event("goto_page", %{"page" => page}, socket) do
    {:noreply,
     push_patch(socket,
       to:
         CollectionsRoutes.to_path(
           socket.assigns.stock,
           socket.assigns.category,
           parse_page(page)
         )
     )}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "pull_collected", payload: payload}, socket) do
    socket = GachaLiveSync.handle_pull_collected(socket, payload)
    banner = LiveUiSync.unwrap_rotation_banner(Gacha.rotation_banner())

    {:noreply,
     socket
     |> assign(:rotation_banner, banner)
     |> assign(:category_tabs, PreviewAvatars.category_tabs(banner))
     |> refresh_collections()}
  end

  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_changed", payload: %{banner: banner}}, socket) do
    {:noreply,
     socket
     |> assign(:rotation_banner, banner)
     |> assign(:category_tabs, PreviewAvatars.category_tabs(banner))
     |> refresh_collections()}
  end

  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_tick", payload: _payload}, socket) do
    {:noreply, socket}
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="landing-page collections-page">
      <div class="landing-bg-radial"></div>
      <div class="landing-bg-grid"></div>

      <.landing_header authenticated={@user_id != nil} />

      <section class="collections-hero landing-shell">
        <p class="landing-section-kicker">🎴 CHARACTER COLLECTIONS</p>
        <h1 class="landing-section-title">{CollectionsRoutes.page_title(@stock, @category, @rotation_banner)}</h1>
        <p class="landing-section-copy">
          {hero_copy(@stock, @category)}
        </p>
      </section>

      <section class="collections-main landing-shell">
        <div class="landing-sort-tabs" role="tablist" aria-label="Filter by stock status">
          <a
            :for={{id, label} <- @stock_tabs}
            href={CollectionsRoutes.to_path(id, @category, 1)}
            class={["landing-sort-tab", @stock == id && "active"]}
            role="tab"
            aria-selected={@stock == id}
          >
            {label}
          </a>
        </div>

        <div class="landing-style-tabs" role="tablist" aria-label="Filter by collection category">
          <a
            :for={{id, label} <- @category_tabs}
            href={CollectionsRoutes.to_path(@stock, id, 1)}
            class={["landing-style-tab", @category == id && "active"]}
            role="tab"
            aria-selected={@category == id}
          >
            {label}
          </a>
        </div>

        <p :if={@pagination.total > 0} class="collections-results-meta" role="status">
          {results_label(@pagination)}
        </p>

        <%= if @page_collections == [] do %>
          <div class="landing-empty">
            <div class="landing-empty-icon">🎴</div>
            <h3>No collections match</h3>
            <p>Try another stock filter or category.</p>
            <a href={~p"/collections"} class="landing-reset-btn">Reset filters</a>
          </div>
        <% else %>
          <div class="collections-grid">
            <article :for={collection <- @page_collections} class="landing-preview-card collections-grid-card">
              <div class="landing-preview-media">
                <img
                  :if={collection.image_url}
                  src={collection.image_url}
                  alt={collection.name}
                  loading="lazy"
                />
                <div :if={is_nil(collection.image_url)} class="rotation-card-placeholder" aria-hidden="true" />
                <span class={["landing-preview-badge", preview_badge_class(collection)]}>
                  {collection.status_label}
                </span>
              </div>
              <div class="landing-preview-body">
                <p class="marketplace-card-eyebrow">{format_category(collection.category)}</p>
                <h3>{collection.name}</h3>
                <p class="landing-preview-stock">{collection.stock_label}</p>
                <a href={~p"/marketplace/characters/#{collection.id}"} class="gacha-inline-link">
                  View collection →
                </a>
              </div>
            </article>
          </div>

          <.pagination_controls
            :if={@pagination.total_pages > 1}
            pagination={@pagination}
            stock={@stock}
            category={@category}
          />
        <% end %>

        <div class="collections-page-actions">
          <a
            href={if @user_id, do: ~p"/forge", else: ~p"/login"}
            class="landing-btn-primary"
          >
            {if @user_id, do: "Open a pack", else: "Sign in to pull"}
          </a>
          <a href={~p"/"} class="landing-btn-ghost">Back to home</a>
        </div>
      </section>

      <.landing_footer authenticated={@user_id != nil} />
    </div>
    """
  end

  attr :pagination, :map, required: true
  attr :stock, :string, required: true
  attr :category, :string, required: true

  defp pagination_controls(assigns) do
    ~H"""
    <nav class="collections-pagination" aria-label="Collection pages">
      <a
        :if={@pagination.page > 1}
        href={CollectionsRoutes.to_path(@stock, @category, @pagination.page - 1)}
        class="collections-page-btn"
        aria-label="Previous page"
        rel="prev"
      >
        ← Previous
      </a>

      <div class="collections-page-numbers" role="group" aria-label="Page numbers">
        <a
          :for={page_num <- 1..@pagination.total_pages}
          href={CollectionsRoutes.to_path(@stock, @category, page_num)}
          class={["collections-page-num", page_num == @pagination.page && "active"]}
          aria-label={"Page #{page_num}"}
          aria-current={if page_num == @pagination.page, do: "page", else: false}
        >
          {page_num}
        </a>
      </div>

      <a
        :if={@pagination.page < @pagination.total_pages}
        href={CollectionsRoutes.to_path(@stock, @category, @pagination.page + 1)}
        class="collections-page-btn"
        aria-label="Next page"
        rel="next"
      >
        Next →
      </a>
    </nav>
    """
  end

  defp refresh_collections(socket) do
    banner = socket.assigns.rotation_banner
    avatars = PreviewAvatars.from_banner(banner)

    filtered =
      avatars
      |> PreviewAvatars.filter(socket.assigns.stock, socket.assigns.category)

    pagination = PreviewAvatars.paginate(filtered, socket.assigns.page)

    assign(socket,
      filtered_collections: filtered,
      page_collections: pagination.items,
      pagination: pagination,
      page: pagination.page
    )
  end

  defp load_banner, do: LiveUiSync.unwrap_rotation_banner(Gacha.rotation_banner())

  defp parse_page(page) when is_binary(page) do
    case Integer.parse(page) do
      {num, _} when num > 0 -> num
      _ -> 1
    end
  end

  defp parse_page(page) when is_integer(page) and page > 0, do: page
  defp parse_page(_), do: 1

  defp hero_copy("available", "all"),
    do: "Collections with sealed case stock remaining. Open packs from the Forge or explore their marketplace hubs."

  defp hero_copy("sold_out", "all"),
    do: "Collections whose sealed cases are fully opened. Browse marketplace listings from collectors who already pulled."

  defp hero_copy("all", "all"),
    do: "Every sealed case in the catalog. Sold-out collections stay listed so you can still explore their marketplace hubs."

  defp hero_copy(_stock, "all"),
    do: "Filtered character collections in the Galx catalog. Open packs or browse marketplace listings."

  defp hero_copy(_stock, _category),
    do: "Browse collections in this category. Open packs from available cases or trade on the marketplace."

  defp results_label(%{total: 0}), do: "No collections"

  defp results_label(%{total: total, page: page, per_page: per_page, total_pages: total_pages}) do
    from = (page - 1) * per_page + 1
    to = min(page * per_page, total)
    "Showing #{from}–#{to} of #{total} collections · Page #{page} of #{total_pages}"
  end

  defp preview_badge_class(%{status: "live"}), do: "landing-preview-badge-live"
  defp preview_badge_class(%{status: "sold_out"}), do: "landing-preview-badge-sold"
  defp preview_badge_class(_), do: "landing-preview-badge-wait"

  defp format_category(category) when is_binary(category) do
    category
    |> String.replace("_", " ")
    |> String.split()
    |> Enum.map_join(" ", &String.capitalize/1)
  end

  defp format_category(_), do: "Collection"
end
