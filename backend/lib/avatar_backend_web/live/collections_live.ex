defmodule AvatarBackendWeb.CollectionsLive do
  @moduledoc false
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents
  import AvatarBackendWeb.PaginationComponents

  alias AvatarBackend.Gacha
  alias AvatarBackendWeb.Landing.{CollectionsRoutes, PreviewAvatars}
  alias AvatarBackendWeb.Pagination.Live, as: PaginationLive
  alias AvatarBackendWeb.{AuthReturnTo, GachaLiveSync, LiveUiSync}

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
    page = if filters.page == :invalid, do: 1, else: filters.page
    filters = %{filters | page: page}

    if CollectionsRoutes.legacy_query?(params) do
      {:noreply, push_patch(socket, to: CollectionsRoutes.to_path(filters.stock, filters.category, page))}
    else
      socket =
        socket
        |> assign(filters)
        |> assign(:page_title, CollectionsRoutes.page_title(filters.stock, filters.category, banner) <> " · Galx")
        |> refresh_collections()

      pagination = socket.assigns.pagination
      path_fn = &CollectionsRoutes.to_path(filters.stock, filters.category, &1)

      case PaginationLive.finalize(socket, raw_page_param(params), pagination, path_fn) do
        {:redirect, to} -> {:noreply, push_patch(socket, to: to)}
        {:ok, socket} -> {:noreply, socket}
      end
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

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "pull_collected", payload: payload}, socket) do
    socket = GachaLiveSync.handle_pull_collected(socket, payload)
    banner = LiveUiSync.unwrap_rotation_banner(Gacha.rotation_banner())

    {:noreply,
     socket
     |> assign(:rotation_banner, banner)
     |> assign(:category_tabs, PreviewAvatars.category_tabs(banner))
     |> refresh_collections()
     |> then(&assign_pagination_seo/1)}
  end

  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_changed", payload: %{banner: banner}}, socket) do
    {:noreply,
     socket
     |> assign(:rotation_banner, banner)
     |> assign(:category_tabs, PreviewAvatars.category_tabs(banner))
     |> refresh_collections()
     |> then(&assign_pagination_seo/1)}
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

      <.landing_header
        authenticated={@user_id != nil}
        user_email={@user_email}
        sign_in_return_to={CollectionsRoutes.to_path(@stock, @category, @page)}
      />

      <section class="collections-hero landing-shell">
        <p class="landing-section-kicker">🎴 CHARACTER COLLECTIONS</p>
        <h1 class="landing-section-title">{CollectionsRoutes.page_title(@stock, @category, @rotation_banner)}</h1>
        <p class="landing-section-copy">
          {hero_copy(@stock, @category)}
        </p>
      </section>

      <section
        id="collections-results"
        class="collections-main landing-shell"
        phx-hook="PaginationScroll"
        data-page={@pagination.page}
      >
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

        <.pagination_summary
          pagination={@pagination}
          noun="collections"
          summary_id="collections-results-status"
          summary_class="collections-results-meta"
        />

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

          <.pagination_nav
            id="collections-pagination"
            page={@pagination.page}
            total_pages={@pagination.total_pages}
            page_path={&CollectionsRoutes.to_path(@stock, @category, &1)}
            aria_label="Collection pages"
            labelledby="collections-results-status"
          />
        <% end %>

        <div class="collections-page-actions">
          <a
            href={if @user_id, do: ~p"/forge", else: AuthReturnTo.sign_in_href("/forge")}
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

  defp assign_pagination_seo(socket) do
    PaginationLive.assign_view(
      socket,
      socket.assigns.pagination,
      &CollectionsRoutes.to_path(socket.assigns.stock, socket.assigns.category, &1)
    )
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

  defp raw_page_param(%{"page" => page}), do: page

  defp raw_page_param(%{"path" => path}) when is_binary(path) do
    case String.split(path, "/", trim: true) do
      ["page", page | _] -> page
      _ -> nil
    end
  end

  defp raw_page_param(%{"path" => ["page", page | _]}), do: page
  defp raw_page_param(_), do: nil

  defp load_banner, do: LiveUiSync.unwrap_rotation_banner(Gacha.rotation_banner())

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
