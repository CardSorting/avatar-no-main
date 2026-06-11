defmodule AvatarBackendWeb.ForgeLive do
  use AvatarBackendWeb, :live_view

  alias AvatarBackend.Gacha
  alias AvatarBackendWeb.{GachaComponents, GachaLiveSync, MarketplaceLiveSync}

  @impl true
  def mount(_params, _session, socket) do
    socket =
      socket
      |> assign(:case_filter, "all")
      |> assign(:rotation_cycle_index, nil)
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
      |> assign(:nav_active, if(socket.assigns.live_action == :collection, do: :collection, else: :forge))
      |> assign(:case_filter, case_filter)
      |> assign(:page_title, page_title(socket.assigns.live_action))

    socket =
      if socket.assigns.live_action == :watchlist do
        acknowledge_watchlist(socket)
      else
        socket
      end

    {:noreply, socket}
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="gacha">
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
            portrait_urls={@portrait_urls}
            inventory_summary={@inventory_summary}
          />
      <% end %>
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

  defp featured_tab(assigns) do
    ~H"""
    <GachaComponents.notification_banner notifications={@notifications} />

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
          Pull from the featured banner — {@stats.booster_case.cards_per_pack} cards per pack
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

    <GachaComponents.upcoming_strip :if={@banner} characters={@banner.upcoming} />

    <GachaComponents.rotation_schedule :if={@banner} schedule={@banner.schedule} />

    <GachaComponents.recent_pulls_feed
      pulls={@recent_pulls}
      highlight_pull_id={@highlight_pull_id}
    />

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
        Browse every sealed case in the catalog. Only featured collections (see
        <a href={~p"/forge"}>Featured banner</a>) can be pulled right now.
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
        No cases match this filter. Try another tab or check the featured banner.
      </p>

      <div class="case-grid">
        <article
          :for={character <- @visible_characters}
          class={[
            "case-card",
            character.exhausted && "case-card-exhausted",
            featured?(@banner, character.id) && "case-card-featured",
            waiting?(@banner, character.id) && "case-card-waiting"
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
            <span :if={featured?(@banner, character.id)} class="status-pill completed">featured</span>
            <span :if={upcoming?(@banner, character.id)} class="status-pill">up next</span>
            <span :if={character.exhausted} class="status-pill cancelled">case empty</span>
            <span
              :if={not character.exhausted and not featured?(@banner, character.id) and not upcoming?(@banner, character.id)}
              class="status-pill"
            >
              later rotation
            </span>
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
  attr :portrait_urls, :map, required: true
  attr :inventory_summary, :map, default: nil

  defp collection_tab(assigns) do
    ~H"""
    <section class="panel">
      <h1>My avatars</h1>
      <p class="lead">
        Your inventory — like a game bag or collection shelf. Sell on the marketplace, track purchases and sales, or keep collecting.
      </p>

      <nav class="gacha-collection-shortcuts" aria-label="Marketplace shortcuts">
        <a href={~p"/marketplace/sell"} class="gacha-collection-shortcut gacha-collection-shortcut-primary">
          Sell an avatar
        </a>
        <a href={~p"/marketplace/my?tab=purchases"} class="gacha-collection-shortcut">Purchases</a>
        <a href={~p"/marketplace/my?tab=sales"} class="gacha-collection-shortcut">Sales</a>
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

      <div :if={@collection != []} class="collection-grid">
        <article :for={entry <- Enum.reverse(@collection)} class="collection-card">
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

      {:error, :rotation_exhausted} ->
        {:noreply,
         socket
         |> assign_forge(pulling: false)
         |> put_flash(:error, rotation_exhausted_message(socket.assigns.banner))}

      {:error, reason} ->
        {:noreply,
         socket
         |> assign_forge(pulling: false)
         |> put_flash(:error, pull_error(reason))}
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
         |> put_flash(:info, "Watching this collection — we'll highlight it on the featured banner")}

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
    {:noreply, MarketplaceLiveSync.handle_user_event(socket, broadcast)}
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
  def handle_info(%Phoenix.Socket.Broadcast{event: "rotation_changed", payload: _payload}, socket) do
    previous_cycle = socket.assigns.rotation_cycle_index
    socket = assign_forge(socket)

    socket =
      if previous_cycle != nil and previous_cycle != socket.assigns.rotation_cycle_index do
        put_flash(socket, :info, rotation_flash(socket.assigns.banner, socket.assigns.user_id))
      else
        socket
      end

    {:noreply, socket}
  end

  @impl true
  def handle_info(:clear_pull_highlight, socket) do
    {:noreply, GachaLiveSync.clear_highlight(socket)}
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
      if socket.assigns[:live_action] == :collection, do: :collection, else: :forge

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
      rotation_cycle_index: cycle_index(context.banner)
    )
  end

  defp acknowledge_watchlist(socket) do
    uid = socket.assigns.user_id

    if uid && socket.assigns.banner do
      Gacha.acknowledge_watchlist_banner(uid, socket.assigns.banner.cycle_index)
    end

    assign_forge(socket)
  end

  defp rotation_flash(banner, uid) do
    alerts = Gacha.watchlist_featured_alerts(uid, banner)

    if alerts != [] do
      names = alerts |> Enum.map(& &1.name) |> Enum.join(", ")
      "Featured banner rotated — #{names} from your watchlist are live"
    else
      "Featured banner rotated — new collections are live"
    end
  end

  defp cycle_index(%{cycle_index: index}), do: index
  defp cycle_index(_), do: nil

  defp tab_active(:index), do: :featured
  defp tab_active(:cases), do: :cases
  defp tab_active(:watchlist), do: :watchlist
  defp tab_active(:collection), do: :collection
  defp tab_active(_), do: :featured

  defp page_title(:index), do: "Featured Banner · Forge"
  defp page_title(:cases), do: "All Cases · Forge"
  defp page_title(:watchlist), do: "Watchlist · Forge"
  defp page_title(:collection), do: "My avatars · Forge"
  defp page_title(_), do: "Gacha Forge"

  defp breadcrumb_page(:cases), do: "All cases"
  defp breadcrumb_page(:watchlist), do: "Watchlist"
  defp breadcrumb_page(:index), do: "Featured banner"
  defp breadcrumb_page(_), do: "Forge"

  defp featured_stats(stats, banner) do
    Map.put(stats, :pool_summary, banner.pool_summary)
  end

  defp filtered_characters(%{stats: %{characters: characters}, banner: banner, case_filter: filter}) do
    case filter do
      "featured" -> Enum.filter(characters, &featured?(banner, &1.id))
      "upcoming" -> Enum.filter(characters, &upcoming?(banner, &1.id))
      "waiting" -> Enum.filter(characters, &waiting?(banner, &1.id))
      _ -> characters
    end
  end

  defp can_pull?(%{remaining_collectibles: remaining}, banner)
       when is_integer(remaining) and remaining > 0 do
    banner != nil and banner.pull_summary.can_pull
  end

  defp can_pull?(_, _), do: false

  defp featured?(nil, _id), do: false
  defp featured?(%{active_character_ids: ids}, id) when is_list(ids), do: id in ids

  defp upcoming?(nil, _id), do: false

  defp upcoming?(%{upcoming: upcoming}, id) when is_list(upcoming) do
    Enum.any?(upcoming, &(&1.id == id))
  end

  defp waiting?(banner, id), do: not featured?(banner, id) and not upcoming?(banner, id)

  defp pull_label(true, _, _), do: "Opening pack…"

  defp pull_label(_, %{remaining_collectibles: 0}, _), do: "All cases empty"

  defp pull_label(_, _, nil), do: "Open featured pack"

  defp pull_label(_, _, %{pull_summary: %{can_pull: true}}), do: "Open featured pack"

  defp pull_label(_, _, %{pool_summary: %{off_rotation_slots: slots}}) when slots > 0,
    do: "Featured cases empty"

  defp pull_label(_, _, _), do: "Featured banner sold out"

  defp rotation_exhausted_message(%{pool_summary: %{off_rotation_slots: slots}}) when slots > 0 do
    "Featured cases are empty — #{slots} cards remain in other collections. Browse All Cases or wait for the next banner."
  end

  defp rotation_exhausted_message(_),
    do: "Featured banner cases are empty — try again when the next rotation starts"

  defp pull_error(:rotation_exhausted),
    do: rotation_exhausted_message(nil)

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
