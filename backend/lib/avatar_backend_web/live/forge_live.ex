defmodule AvatarBackendWeb.ForgeLive do
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents
  import AvatarBackendWeb.PaginationComponents

  alias AvatarBackend.{CreditBundles, CreditPurchases, Credits, Gacha, Payments.Stripe}
  alias AvatarBackendWeb.Forge.CollectionRoutes
  alias AvatarBackendWeb.Pagination
  alias AvatarBackendWeb.Pagination.Live, as: PaginationLive
  alias AvatarBackendWeb.{CreditsComponents, GachaComponents, GachaLiveSync, MarketplaceLiveSync}

  @impl true
  def mount(_params, _session, socket) do
    socket =
      socket
      |> assign(:case_filter, "all")
      |> assign(:rotation_cycle_index, nil)
      |> assign(:recent_pulls_limit, 6)
      |> assign(:checkout_busy, false)
      |> assign(:collection_page, 1)
      |> assign(:pagination, nil)
      |> assign(:paginated_items, [])
      |> GachaLiveSync.subscribe()
      |> assign_forge()

    socket =
      if Phoenix.LiveView.connected?(socket) and is_binary(socket.assigns[:user_id]) do
        MarketplaceLiveSync.subscribe_user(socket, socket.assigns.user_id)
      else
        socket
      end

    {:ok, socket}
  end

  @impl true
  def handle_params(params, _uri, socket) do
    case_filter = params["filter"] || Map.get(socket.assigns, :case_filter, "all")

    socket =
      socket
      |> assign(:nav_active, nav_active(socket.assigns.live_action))
      |> assign(:case_filter, case_filter)
      |> assign(:page_title, page_title(socket.assigns.live_action))
      |> maybe_credit_purchase_flash(params)

    socket =
      if socket.assigns.live_action == :watchlist do
        acknowledge_watchlist(socket)
      else
        socket
      end

    if socket.assigns.live_action == :collection do
      case finalize_collection_pagination(socket, params) do
        {:redirect, to} -> {:noreply, push_patch(socket, to: to)}
        {:ok, socket} -> {:noreply, socket}
      end
    else
      {:noreply, PaginationLive.clear(socket)}
    end
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="landing-page forge-page">
      <div class="landing-bg-radial"></div>
      <div class="landing-bg-grid"></div>

      <.landing_header authenticated={true} user_email={@user_email} />

      <div class="gacha forge-main landing-shell">
        <GachaComponents.nav_tabs
          active={tab_active(@live_action)}
          watchlist_featured_count={@watchlist.featured_count}
        />

        <p class="gacha-breadcrumb">
          <a href={~p"/"}>Home</a>
          <span aria-hidden="true">/</span>
          <a href={~p"/forge"}>Forge</a>
          <span :if={@live_action == :collection} aria-hidden="true">/</span>
          <span :if={@live_action == :collection} aria-current="page">My avatars</span>
          <span :if={@live_action != :collection} aria-current="page">{breadcrumb_page(@live_action)}</span>
        </p>

        <%= case @live_action do %>
          <% :index -> %>
            <.featured_tab
              banner={@banner}
              stats={@stats}
              pulling={@pulling}
              collection={@collection}
              watched_ids={@watchlist.ids}
              notifications={@watchlist.notifications}
              recent_pulls={@recent_pulls}
              credits={@credits}
              credits_limit={@credits_limit}
            />
          <% :cases -> %>
            <.cases_tab
              banner={@banner}
              stats={@stats}
              portrait_urls={@portrait_urls}
              case_filter={@case_filter}
              watched_ids={@watchlist.ids}
            />
          <% :watchlist -> %>
            <GachaComponents.watchlist_panel entries={@watchlist.entries} />
          <% :collection -> %>
            <.collection_tab
              collection={@collection}
              paginated_items={@paginated_items}
              pagination={@pagination}
              portrait_urls={@portrait_urls}
              inventory_summary={@inventory_summary}
            />
          <% :credits -> %>
            <CreditsComponents.buy_credits_panel
              credits={@credits}
              credits_limit={@credits_limit}
              bundles={@credit_bundles}
              checkout_available={@checkout_available}
              checkout_busy={@checkout_busy}
            />
        <% end %>
      </div>

      <.landing_footer authenticated={true} />
    </div>
    """
  end

  attr :banner, :map
  attr :stats, :map, required: true
  attr :pulling, :boolean, required: true
  attr :collection, :list, required: true
  attr :watched_ids, :list, required: true
  attr :notifications, :list, required: true
  attr :recent_pulls, :list, required: true
  attr :credits, :integer, default: nil
  attr :credits_limit, :integer, default: nil

  defp featured_tab(assigns) do
    ~H"""
    <GachaComponents.notification_banner notifications={@notifications} />

    <CreditsComponents.credits_strip credits={@credits} credits_limit={@credits_limit} />

    <GachaComponents.how_it_works />

    <GachaComponents.featured_hero
      :if={@banner}
      banner={@banner}
      watched_ids={@watched_ids}
    />

    <GachaComponents.stats_strip :if={@banner} stats={featured_stats(@stats, @banner)} />

    <section class="panel gacha-machine">
      <div class="gacha-window">
        <span class="gacha-label">Open a pack</span>
        <p class="gacha-pool">
          Pull from any available collection — {@stats.booster_case.cards_per_pack} cards per pack
        </p>
        <p class="gacha-hint">
          Each case holds {@stats.booster_case.total_cards} cards across
          {@stats.booster_case.total_packs} packs.
        </p>
      </div>

      <div class="actions">
        <.button
          type="button"
          phx-click="pull"
          disabled={@pulling or not can_pull?(@stats, @banner)}
          class="btn-gacha"
        >
          {pull_label(@pulling, @stats, @banner)}
        </.button>
      </div>
      <p :if={@banner} class="gacha-hint gacha-pull-note">{@banner.pull_summary.status_label}</p>
    </section>

    <GachaComponents.recent_pulls_feed pulls={@recent_pulls} feed_id="forge" limit={6} />

    <section :if={@collection != []} class="panel gacha-recent-pulls">
      <div class="gacha-recent-head">
        <h2>Your avatars</h2>
        <a href={~p"/forge/collection"} class="gacha-inline-link">View all</a>
      </div>
      <div class="collection-list">
        <article :for={entry <- Enum.take(@collection, 3)} class="collection-item">
          <div>
            <p class="job-name">{entry.display_name || entry.character_name}</p>
            <p class="job-subtitle">{entry.character_name} · {entry.variation_name}</p>
          </div>
          <span class={[
            "status-pill",
            entry.listing_status == :listed && "status-pill-listed",
            entry.listing_status != :listed && "completed"
          ]}>
            {entry.listing_status_label || if(entry.listing_status == :listed, do: "For sale", else: "Yours")}
          </span>
        </article>
      </div>
    </section>
    """
  end

  attr :banner, :map
  attr :stats, :map, required: true
  attr :portrait_urls, :map, required: true
  attr :case_filter, :string, required: true
  attr :watched_ids, :list, required: true

  defp cases_tab(assigns) do
    assigns = assign(assigns, :visible_characters, filtered_characters(assigns))

    ~H"""
    <section class="panel">
      <h1>All character cases</h1>
      <p class="lead">
        Browse every sealed case in the catalog. Open packs from any collection with stock remaining on the
        <a href={~p"/forge"}>Forge</a>.
      </p>

      <GachaComponents.case_filter_tabs active={@case_filter} />

      <div :if={@stats.categories != []} class="category-grid">
        <article :for={category <- @stats.categories} class="category-card">
          <h3>{category.name}</h3>
          <p>{category.remaining} / {category.total} cards left</p>
          <p class="job-subtitle">{category.characters} cases · {category.variations_per_character} print runs</p>
        </article>
      </div>

      <p :if={@visible_characters == []} class="gacha-empty-inline">
        No cases match this filter. Try another tab.
      </p>

      <div class="case-grid">
        <article
          :for={character <- @visible_characters}
          class={[
            "case-card",
            character.exhausted && "case-card-exhausted"
          ]}
        >
          <div class="case-card-media">
            <img
              :if={@portrait_urls[character.id]}
              src={@portrait_urls[character.id]}
              alt={character.name}
              loading="lazy"
            />
            <div :if={is_nil(@portrait_urls[character.id])} class="rotation-card-placeholder" aria-hidden="true" />
          </div>
          <div class="case-card-head">
            <h3>{character.name}</h3>
            <span :if={character.exhausted} class="status-pill cancelled">sold out</span>
            <span :if={not character.exhausted} class="status-pill completed">available</span>
          </div>
          <p class="job-subtitle">{format_category(character.category)}</p>
          <p class="case-progress">
            {character.remaining} / {character.capacity} cards ·
            {character.packs_remaining} / {character.packs_total} packs left
          </p>
          <div class="progress-bar" aria-hidden="true">
            <div class="progress-fill" style={"width: #{case_progress_percent(character)}%"} />
          </div>
          <div class="rotation-card-actions">
            <a href={~p"/marketplace/characters/#{character.id}"} class="gacha-inline-link">
              Marketplace listings
            </a>
            <GachaComponents.watch_button
              character_id={character.id}
              watched={character.id in @watched_ids}
            />
          </div>
        </article>
      </div>
    </section>
    """
  end

  attr :collection, :list, required: true
  attr :paginated_items, :list, required: true
  attr :pagination, :map, default: nil
  attr :portrait_urls, :map, required: true
  attr :inventory_summary, :map, default: nil

  defp collection_tab(assigns) do
    assigns = assign(assigns, :collection_page_path, &CollectionRoutes.collection_path/1)

    ~H"""
    <section
      id="forge-collection-results"
      class="panel"
      phx-hook="PaginationScroll"
      data-page={@pagination && @pagination.page}
    >
      <h1>My avatars</h1>
      <p class="lead">
        Your inventory — like a game bag or collection shelf. Sell on the marketplace, track purchases and sales, or keep collecting.
      </p>

      <nav class="gacha-collection-shortcuts" aria-label="Marketplace shortcuts">
        <a href={~p"/marketplace/sell"} class="gacha-collection-shortcut gacha-collection-shortcut-primary">
          Sell an avatar
        </a>
        <a href={~p"/marketplace/my#purchases"} class="gacha-collection-shortcut">Purchases</a>
        <a href={~p"/marketplace/my#sales"} class="gacha-collection-shortcut">Sales</a>
        <a href={~p"/marketplace/my"} class="gacha-collection-shortcut">My activity</a>
      </nav>

      <p :if={@inventory_summary && @inventory_summary["total"] > 0} class="gacha-inventory-summary" role="status">
        {@inventory_summary["summaryLabel"]}
      </p>

      <div :if={@collection == []} class="gacha-empty">
        <p>No avatars yet.</p>
        <p class="gacha-empty-hint">
          Open a pack in the Forge — your avatar shows up here when the image finishes generating.
          You can then sell it on the marketplace or keep collecting.
        </p>
        <nav class="gacha-inventory-journey" aria-label="What to do next">
          <ol class="gacha-inventory-journey-steps">
            <li><a href={~p"/forge"}>Open a pack</a></li>
            <li><span aria-hidden="true">→</span></li>
            <li><span>Wait for image</span></li>
            <li><span aria-hidden="true">→</span></li>
            <li><a href={~p"/marketplace/sell"}>Sell on marketplace</a></li>
          </ol>
        </nav>
        <a href={~p"/forge"} class="btn-gacha-link">Open your first pack</a>
      </div>

      <.pagination_summary
        :if={@pagination}
        pagination={@pagination}
        noun="avatars"
        summary_id="forge-collection-results-status"
        summary_class="gacha-collection-results-meta"
      />

      <div :if={@paginated_items != []} class="collection-grid">
        <article :for={entry <- @paginated_items} class="collection-card">
          <div class="collection-card-media">
            <img
              :if={entry.image_url}
              src={entry.image_url}
              alt={entry.display_name || entry.character_name}
              loading="lazy"
            />
            <img
              :if={is_nil(entry.image_url) and @portrait_urls[entry.character_id]}
              src={@portrait_urls[entry.character_id]}
              alt={entry.character_name}
              loading="lazy"
            />
            <div
              :if={is_nil(entry.image_url) and is_nil(@portrait_urls[entry.character_id])}
              class="rotation-card-placeholder"
              aria-hidden="true"
            />
          </div>
          <div class="collection-card-body">
            <p class="job-name">{entry.display_name || entry.character_name}</p>
            <p class="job-subtitle">{entry.character_name} · {entry.variation_name}</p>
            <div class="collection-card-actions">
              <span class={[
                "status-pill",
                entry.listing_status == :listed && "status-pill-listed",
                entry.listing_status == :generating && "status-pill-pending",
                entry.listing_status == :owned && "completed"
              ]}>
                {entry.listing_status_label || "Yours"}
              </span>
              <a
                :if={entry.listing_status == :generating and entry.batch_path}
                href={entry.batch_path}
                class="gacha-inline-link"
              >
                View generation progress
              </a>
              <a
                :if={entry.listing_status == :listed and entry.listing_path}
                href={entry.listing_path}
                class="gacha-inline-link"
              >
                View your listing
              </a>
              <a
                :if={entry.listing_status == :owned}
                href={~p"/marketplace/sell?#{%{item: entry.collectible_id}}"}
                class="gacha-inline-link"
              >
                Sell on marketplace
              </a>
              <a
                :if={entry.character_id}
                href={~p"/marketplace/characters/#{entry.character_id}"}
                class="gacha-inline-link"
              >
                Browse shop
              </a>
            </div>
          </div>
        </article>
      </div>

      <.pagination_nav
        :if={@pagination}
        id="forge-collection-pagination"
        page={@pagination.page}
        total_pages={@pagination.total_pages}
        page_path={@collection_page_path}
        aria_label="My avatars pages"
        labelledby="forge-collection-results-status"
      />
    </section>
    """
  end

  @impl true
  def handle_event("pull", _params, socket) do
    uid = socket.assigns.user_id
    socket = assign(socket, pulling: true) |> clear_flash()

    case Gacha.create_pull(uid) do
      {:ok, %{batch: batch, pull: pull}} ->
        {:noreply,
         socket
         |> assign_forge(pulling: false)
         |> put_flash(:info, "Opened a pack — #{pull.display_name}")
         |> push_navigate(to: ~p"/batches/#{batch.id}")}

      {:error, reason} ->
        {:noreply,
         socket
         |> assign_forge(pulling: false)
         |> put_flash(:error, pull_error(reason))}
    end
  end

  @impl true
  def handle_event("buy_credits", %{"bundle-id" => bundle_id}, socket) do
    uid = socket.assigns.user_id
    success_url = url(~p"/forge/credits?credits=purchased")
    cancel_url = url(~p"/forge/credits?credits=cancelled")

    socket = assign(socket, :checkout_busy, true)

    case CreditPurchases.create_checkout(uid, bundle_id,
           success_url: success_url,
           cancel_url: cancel_url
         ) do
      {:ok, %{"checkoutUrl" => checkout_url}} ->
        {:noreply, redirect(socket, external: checkout_url)}

      {:error, :bundle_not_found} ->
        {:noreply,
         socket
         |> assign(:checkout_busy, false)
         |> put_flash(:error, "That credit bundle is no longer available")}

      {:error, :payments_unavailable} ->
        {:noreply,
         socket
         |> assign(:checkout_busy, false)
         |> put_flash(:error, "Card checkout is not configured yet")}

      {:error, :checkout_failed} ->
        {:noreply,
         socket
         |> assign(:checkout_busy, false)
         |> put_flash(:error, "Could not start checkout — try again")}

      {:error, _} ->
        {:noreply,
         socket
         |> assign(:checkout_busy, false)
         |> put_flash(:error, "Could not start checkout")}
    end
  end

  @impl true
  def handle_event("filter_cases", %{"filter" => filter}, socket) do
    {:noreply, push_patch(socket, to: ~p"/forge/cases?#{%{filter: filter}}")}
  end

  @impl true
  def handle_event("dismiss_watch_notifications", _params, socket) do
    {:noreply, acknowledge_watchlist(socket)}
  end

  @impl true
  def handle_event("toggle_watch", %{"character-id" => character_id}, socket) do
    uid = socket.assigns.user_id

    case Gacha.toggle_watch(uid, character_id) do
      {:ok, true} ->
        {:noreply,
         socket
         |> assign_forge()
         |> put_flash(:info, "Watching this collection — saved to your watchlist")}

      {:ok, false} ->
        {:noreply,
         socket
         |> assign_forge()
         |> put_flash(:info, "Removed from watchlist")}

      {:error, reason} ->
        {:noreply, put_flash(socket, :error, "Could not update watchlist (#{inspect(reason)})")}
    end
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{topic: "marketplace:user:" <> _} = broadcast, socket) do
    {:noreply, socket |> MarketplaceLiveSync.handle_user_event(broadcast) |> assign_forge()}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "pull_collected", payload: payload}, socket) do
    {:noreply,
     socket
     |> GachaLiveSync.handle_pull_collected(payload)
     |> maybe_refresh_collection_pagination()}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_tick", payload: payload}, socket) do
    {:noreply, GachaLiveSync.handle_rotation_tick(socket, payload)}
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_changed", payload: _payload}, socket) do
    {:noreply, assign_forge(socket)}
  end

  defp assign_forge(socket, opts \\ []) do
    pulling = Keyword.get(opts, :pulling, Map.get(socket.assigns, :pulling, false))
    uid = Map.get(socket.assigns, :user_id)
    context = Gacha.forge_context(uid)

    inventory_summary =
      case uid do
        uid when is_binary(uid) ->
          case AvatarBackend.Marketplace.collection_summary(uid) do
            {:ok, summary} -> summary
            _ -> nil
          end

        _ ->
          nil
      end

    nav_active =
      case socket.assigns[:live_action] do
        :collection -> :collection
        :credits -> :credits
        _ -> :forge
      end

    {credits, credits_limit} = user_credit_balance(uid)

    socket
    |> assign(
      pulling: pulling,
      stats: context.stats,
      collection: Gacha.collection(uid),
      inventory_summary: inventory_summary,
      banner: context.banner,
      portrait_urls: context.portrait_urls,
      watchlist: context.watchlist,
      recent_pulls: Gacha.recent_pulls(6),
      nav_active: nav_active,
      rotation_cycle_index: cycle_index(context.banner),
      credits: credits,
      credits_limit: credits_limit,
      credit_bundles: Enum.map(CreditBundles.list(), &CreditBundles.to_public_map/1),
      checkout_available: Stripe.configured?()
    )
    |> maybe_refresh_collection_pagination()
  end

  defp maybe_refresh_collection_pagination(socket) do
    if socket.assigns[:live_action] == :collection do
      refresh_collection_pagination(socket, socket.assigns[:collection_page] || 1)
    else
      socket
    end
  end

  defp finalize_collection_pagination(socket, params) do
    pagination = collection_pagination(socket.assigns.collection, CollectionRoutes.parse_page(params["page"]))

    PaginationLive.finalize(socket, params["page"], pagination, &CollectionRoutes.collection_path/1)
    |> case do
      {:ok, socket} -> {:ok, assign(socket, :collection_page, pagination.page)}
      other -> other
    end
  end

  defp refresh_collection_pagination(socket, page) do
    pagination = collection_pagination(socket.assigns.collection, page)

    socket
    |> assign(:collection_page, pagination.page)
    |> PaginationLive.assign_view(pagination, &CollectionRoutes.collection_path/1)
  end

  defp collection_pagination(collection, page) do
    collection
    |> collection_items_for_display()
    |> Pagination.paginate(page, Pagination.per_page(:grid))
  end

  defp collection_items_for_display(collection) do
    Enum.reverse(collection)
  end

  defp user_credit_balance(uid) when is_binary(uid) and uid != "" do
    case Credits.get_user_credits(uid, nil) do
      {:ok, %{credits_remaining: balance, credits_limit: limit}} -> {balance, limit}
      _ -> {nil, nil}
    end
  end

  defp user_credit_balance(_), do: {nil, nil}

  defp maybe_credit_purchase_flash(socket, %{"credits" => "purchased"}) do
    put_flash(socket, :info, "Payment received — credits will appear on your balance shortly")
  end

  defp maybe_credit_purchase_flash(socket, %{"credits" => "cancelled"}) do
    put_flash(socket, :info, "Checkout cancelled — no credits were charged")
  end

  defp maybe_credit_purchase_flash(socket, _params), do: socket

  defp nav_active(:collection), do: :collection
  defp nav_active(:credits), do: :credits
  defp nav_active(_), do: :forge

  defp acknowledge_watchlist(socket) do
    uid = socket.assigns.user_id

    if uid && socket.assigns.banner do
      Gacha.acknowledge_watchlist_banner(uid, socket.assigns.banner.cycle_index)
    end

    assign_forge(socket)
  end

  defp cycle_index(%{cycle_index: index}), do: index
  defp cycle_index(_), do: nil

  defp tab_active(:index), do: :featured
  defp tab_active(:cases), do: :cases
  defp tab_active(:watchlist), do: :watchlist
  defp tab_active(:collection), do: :collection
  defp tab_active(:credits), do: :credits
  defp tab_active(_), do: :featured

  defp page_title(:index), do: "Open Packs · Forge"
  defp page_title(:cases), do: "All Cases · Forge"
  defp page_title(:watchlist), do: "Watchlist · Forge"
  defp page_title(:collection), do: "My avatars · Forge"
  defp page_title(:credits), do: "Top up credits · Forge"
  defp page_title(_), do: "Gacha Forge"

  defp breadcrumb_page(:cases), do: "All cases"
  defp breadcrumb_page(:watchlist), do: "Watchlist"
  defp breadcrumb_page(:credits), do: "Credits"
  defp breadcrumb_page(:index), do: "Open packs"
  defp breadcrumb_page(_), do: "Forge"

  defp featured_stats(stats, banner) do
    Map.put(stats, :pool_summary, banner.pool_summary)
  end

  defp filtered_characters(%{stats: %{characters: characters}, case_filter: filter}) do
    case filter do
      "available" -> Enum.filter(characters, &(not &1.exhausted))
      "sold_out" -> Enum.filter(characters, & &1.exhausted)
      _ -> characters
    end
  end

  defp can_pull?(%{remaining_collectibles: remaining}, banner)
       when is_integer(remaining) and remaining > 0 do
    banner != nil and banner.pull_summary.can_pull
  end

  defp can_pull?(_, _), do: false

  defp pull_label(true, _, _), do: "Opening pack…"

  defp pull_label(_, %{remaining_collectibles: 0}, _), do: "All cases empty"

  defp pull_label(_, _, nil), do: "Open a pack"

  defp pull_label(_, _, %{pull_summary: %{can_pull: true}}), do: "Open a pack"

  defp pull_label(_, _, _), do: "All collections sold out"

  defp pull_error(:sold_out), do: "Every sealed case has been fully opened"
  defp pull_error(:catalog_not_found), do: "Gacha catalog is missing"
  defp pull_error(:invalid_catalog), do: "Gacha catalog is invalid"
  defp pull_error(:empty_catalog), do: "Gacha catalog has no characters"
  defp pull_error(:missing_character_image), do: "A character reference image is missing"
  defp pull_error(:already_claimed), do: "That print run was just claimed by another pull"
  defp pull_error({:insufficient_variations, id, count}), do: "#{id} only has #{count} variations (need 8+)"
  defp pull_error(reason) when is_binary(reason), do: reason
  defp pull_error(reason), do: "Could not pull (#{inspect(reason)})"

  defp case_progress_percent(%{capacity: 0}), do: 0

  defp case_progress_percent(%{capacity: capacity, remaining: remaining}) do
    opened = capacity - remaining
    Float.round(opened / capacity * 100, 1)
  end

  defp format_category(category) do
    category |> String.replace("_", " ") |> String.capitalize()
  end
end
