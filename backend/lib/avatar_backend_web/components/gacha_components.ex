defmodule AvatarBackendWeb.GachaComponents do
  @moduledoc false
  use AvatarBackendWeb, :html

  alias AvatarBackendWeb.AuthReturnTo

  attr :active, :atom, required: true
  attr :watchlist_featured_count, :integer, default: 0

  def nav_tabs(assigns) do
    ~H"""
    <nav class="gacha-tabs" aria-label="Forge sections">
      <.tab_link label="Open packs" to={~p"/forge"} active={@active == :featured} />
      <.tab_link label="All cases" to={~p"/forge/cases"} active={@active == :cases} />
      <.tab_link
        label={watchlist_tab_label(@watchlist_featured_count)}
        to={~p"/forge/watchlist"}
        active={@active == :watchlist}
        badge={@watchlist_featured_count > 0}
      />
      <.tab_link label="My avatars" to={~p"/forge/collection"} active={@active == :collection} />
      <.tab_link label="Credits" to={~p"/forge/credits"} active={@active == :credits} />
    </nav>
    """
  end

  attr :label, :string, required: true
  attr :to, :string, required: true
  attr :active, :boolean, default: false
  attr :badge, :boolean, default: false

  defp tab_link(assigns) do
    ~H"""
    <a href={@to} class={["gacha-tab", @active && "gacha-tab-active", @badge && "gacha-tab-badge"]}>
      {@label}
    </a>
    """
  end

  attr :character_id, :string, required: true
  attr :watched, :boolean, default: false

  def watch_button(assigns) do
    ~H"""
    <button
      type="button"
      phx-click="toggle_watch"
      phx-value-character-id={@character_id}
      class={["gacha-watch-btn", @watched && "gacha-watch-btn-active"]}
      aria-pressed={@watched}
      title={if @watched, do: "Stop watching this collection", else: "Save this collection to your watchlist"}
    >
      {if @watched, do: "★ Watching", else: "☆ Watch"}
    </button>
    """
  end

  attr :notifications, :list, required: true

  def notification_banner(assigns) do
    ~H"""
    <section :if={@notifications != []} class="panel gacha-notification-banner" role="status">
      <div>
        <span class="gacha-label">Watchlist alert</span>
        <h2>Watched collections have stock</h2>
        <ul class="gacha-notification-list">
          <li :for={note <- @notifications}>{note.message}</li>
        </ul>
      </div>
      <div class="gacha-notification-actions">
        <a href={~p"/forge/watchlist"} class="gacha-inline-link">View watchlist</a>
        <button type="button" phx-click="dismiss_watch_notifications" class="gacha-watch-btn">
          Dismiss
        </button>
      </div>
    </section>
    """
  end

  attr :pulls, :list, required: true
  attr :title, :string, default: "Recent community pulls"
  attr :subtitle, :string, default: "Latest avatars opened from Forge packs."
  attr :feed_id, :string, default: "main"
  attr :limit, :integer, default: 8
  attr :variant, :atom, default: :default, values: [:default, :compact]
  attr :cta_href, :string, default: nil
  attr :cta_label, :string, default: "Open packs →"

  def recent_pulls_feed(assigns) do
    visible_pulls = Enum.take(assigns.pulls, assigns.limit)
    compact? = assigns.variant == :compact

    assigns =
      assigns
      |> assign(:visible_pulls, visible_pulls)
      |> assign(:compact?, compact?)
      |> assign(
        :placeholder_count,
        if(compact?, do: max(assigns.limit - length(visible_pulls), 0), else: 0)
      )

    ~H"""
    <section
      id={"gacha-pull-feed-#{@feed_id}"}
      class={[
        "gacha-activity-feed",
        !@compact? && "panel",
        @compact? && "gacha-activity-feed-compact"
      ]}
      phx-hook="GachaPullFeed"
      data-pull-limit={@limit}
      aria-live="polite"
    >
      <%= if @compact? do %>
        <div class="gacha-recent-head gacha-recent-head-compact">
          <div>
            <h2>
              <span class="gacha-activity-live-dot" aria-hidden="true" />
              {@title}
            </h2>
            <p :if={@subtitle != ""} class="gacha-hint gacha-hint-compact">{@subtitle}</p>
          </div>
          <a :if={@cta_href} href={@cta_href} class="gacha-inline-link gacha-activity-cta">
            {@cta_label}
          </a>
        </div>
        <p :if={@visible_pulls == []} class="gacha-hint gacha-activity-empty gacha-activity-empty-compact" data-pull-empty>
          Waiting for the next pull…
        </p>
        <div
          id={"gacha-pull-feed-grid-#{@feed_id}"}
          class="gacha-activity-strip"
          data-pull-grid
        >
          <.pull_activity_card :for={pull <- @visible_pulls} pull={pull} compact />
          <.pull_activity_placeholder :for={_ <- 1..@placeholder_count} />
        </div>
      <% else %>
        <div class="gacha-recent-head">
          <div>
            <h2>{@title}</h2>
            <p :if={@subtitle != ""} class="gacha-hint">{@subtitle}</p>
          </div>
        </div>
        <p :if={@visible_pulls == []} class="gacha-hint gacha-activity-empty" data-pull-empty>
          Waiting for the next community pull…
        </p>
        <div
          id={"gacha-pull-feed-grid-#{@feed_id}"}
          class={["gacha-activity-grid", @visible_pulls == [] && "gacha-activity-grid-hidden"]}
          data-pull-grid
        >
          <.pull_activity_card :for={pull <- @visible_pulls} pull={pull} />
        </div>
      <% end %>
    </section>
    """
  end

  attr :pull, :map, required: true
  attr :compact, :boolean, default: false

  defp pull_activity_card(%{compact: true} = assigns) do
    ~H"""
    <article class="gacha-activity-mini" data-pull-id={@pull.id} title={@pull.display_name}>
      <div class="gacha-activity-mini-media">
        <img
          :if={@pull.image_url}
          src={@pull.image_url}
          alt={@pull.display_name}
          loading="lazy"
        />
        <div :if={is_nil(@pull.image_url)} class="rotation-card-placeholder" aria-hidden="true" />
      </div>
      <p class="gacha-activity-mini-name">{@pull.display_name}</p>
      <p class="gacha-activity-mini-time job-subtitle" data-pull-collected-at={@pull.collected_at}>
        {@pull.time_ago_label}
      </p>
    </article>
    """
  end

  defp pull_activity_card(assigns) do
    ~H"""
    <article class="gacha-activity-card" data-pull-id={@pull.id}>
      <div class="gacha-activity-media">
        <img
          :if={@pull.image_url}
          src={@pull.image_url}
          alt={@pull.display_name}
          loading="lazy"
        />
        <div :if={is_nil(@pull.image_url)} class="rotation-card-placeholder" aria-hidden="true" />
        <span :if={@pull.featured_pull} class="rotation-card-badge rotation-card-badge-live">
          Featured
        </span>
      </div>
      <div class="gacha-activity-body">
        <p class="job-name">{@pull.display_name}</p>
        <p class="job-subtitle" data-pull-collected-at={@pull.collected_at}>
          {@pull.time_ago_label}
        </p>
      </div>
    </article>
    """
  end

  defp pull_activity_placeholder(assigns) do
    ~H"""
    <article class="gacha-activity-mini gacha-activity-mini-placeholder" aria-hidden="true">
      <div class="gacha-activity-mini-media">
        <span class="gacha-activity-placeholder-mark">🎴</span>
      </div>
      <p class="gacha-activity-mini-name gacha-activity-mini-name-muted">—</p>
      <p class="gacha-activity-mini-time">—</p>
    </article>
    """
  end

  attr :stats, :map, required: true

  def live_stats_strip(assigns) do
    ~H"""
    <div id="gacha-live-stats-strip" class="gacha-live-stats" data-gacha-live-stats>
      <span><span data-stat="featured_live">{@stats.featured_live}</span> collections available</span>
      <span><span data-stat="cards_remaining">{@stats.cards_remaining}</span> cards remaining</span>
      <span><span data-stat="pulls_today">{@stats.pulls_today}</span> pulls in 24h</span>
    </div>
    """
  end

  attr :entries, :list, required: true

  def watchlist_panel(assigns) do
    ~H"""
    <section class="panel">
      <h1>Watchlist</h1>
      <p class="lead">
        Save collections you care about. We highlight when they still have stock available.
      </p>

      <div :if={@entries == []} class="gacha-empty">
        <p>No watched collections yet.</p>
        <a href={~p"/forge/cases"} class="btn-gacha-link">Browse all cases</a>
      </div>

      <div :if={@entries != []} class="watchlist-grid">
        <article
          :for={entry <- @entries}
          class={["watchlist-card", entry.featured_now && "watchlist-card-live"]}
        >
          <div class="watchlist-card-media">
            <img :if={entry.image_url} src={entry.image_url} alt={entry.name} loading="lazy" />
            <div :if={is_nil(entry.image_url)} class="rotation-card-placeholder" aria-hidden="true" />
          </div>
          <div class="watchlist-card-body">
            <p class="marketplace-card-eyebrow">{format_category(entry.category)}</p>
            <h3>{entry.name}</h3>
            <span class={["status-pill", entry.featured_now && "completed"]}>{entry.rotation_label}</span>
            <div class="watchlist-card-actions">
              <.watch_button character_id={entry.id} watched={true} />
              <a :if={entry.featured_now} href={~p"/forge"} class="gacha-inline-link">Open a pack</a>
              <a href={~p"/marketplace/characters/#{entry.id}"} class="gacha-inline-link">Marketplace</a>
            </div>
          </div>
        </article>
      </div>
    </section>
    """
  end

  attr :banner, :map, required: true

  def marketplace_banner_strip(assigns) do
    ~H"""
    <section class="panel marketplace-banner-strip">
      <div class="marketplace-banner-strip-head">
        <div>
          <span class="gacha-label">Forge collections</span>
          <h2>{@banner.headline}</h2>
          <p class="gacha-hint">{@banner.pull_summary.status_label}</p>
        </div>
      </div>
      <div class="marketplace-banner-strip-names">
        <span
          :for={character <- @banner.characters}
          class={["status-pill", character.status == "live" && "completed"]}
        >
          {character.name}
        </span>
      </div>
      <a href={~p"/forge"} class="gacha-inline-link">Open packs in the Forge →</a>
    </section>
    """
  end

  attr :stats, :map, default: nil

  def stats_strip(assigns) do
    ~H"""
    <div :if={@stats} class="gacha-stats-strip">
      <article class="gacha-stat-card">
        <span class="gacha-stat-label">Pool stock</span>
        <strong>{@stats.pool_summary.featured_slots_label}</strong>
      </article>
      <article class="gacha-stat-card">
        <span class="gacha-stat-label">Global stock</span>
        <strong>{@stats.remaining_collectibles} / {@stats.total_collectibles}</strong>
      </article>
      <article class="gacha-stat-card">
        <span class="gacha-stat-label">Case format</span>
        <strong>
          {@stats.booster_case.boxes_per_case}×{@stats.booster_case.packs_per_box}×{@stats.booster_case.cards_per_pack}
        </strong>
      </article>
    </div>
    """
  end

  attr :banner, :map, required: true
  attr :watched_ids, :list, default: []

  def featured_hero(assigns) do
    ~H"""
    <section class="panel rotation-hero">
      <div class="rotation-hero-top">
        <div>
          <span class="gacha-label rotation-hero-badge">All collections</span>
          <h1 class="rotation-hero-title">{@banner.headline}</h1>
          <p class="rotation-hero-lead">{@banner.subheadline}</p>
          <p class="rotation-hero-meta">{@banner.roster_size} total collections</p>
          <p :if={@banner.pull_summary.odds_label} class="rotation-odds-label">{@banner.pull_summary.odds_label}</p>
        </div>
      </div>

      <div class="rotation-banner-grid">
        <.featured_card
          :for={character <- @banner.characters}
          character={character}
          watched={character.id in @watched_ids}
        />
      </div>

      <p class="gacha-hint rotation-banner-foot">
        {@banner.pull_summary.status_label}
      </p>
    </section>
    """
  end

  attr :banner, :map, required: true
  attr :authenticated, :boolean, default: false

  def banner_teaser(assigns) do
    ~H"""
    <section class="landing-banner-teaser landing-shell">
      <div class="landing-banner-teaser-head">
        <div>
          <p class="landing-section-kicker">🎴 ALL COLLECTIONS</p>
          <h2 class="landing-banner-teaser-title">{@banner.headline}</h2>
          <p class="landing-banner-teaser-copy">{@banner.subheadline}</p>
        </div>
      </div>

      <div class="landing-banner-carousel" tabindex="0" aria-label="Collections carousel">
        <article :for={character <- @banner.characters} class="landing-banner-teaser-card">
          <div class="landing-banner-teaser-media">
            <img
              :if={character.image_url}
              src={character.image_url}
              alt={character.name}
              loading="lazy"
            />
            <div :if={is_nil(character.image_url)} class="rotation-card-placeholder" aria-hidden="true" />
          </div>
          <div>
            <p class="marketplace-card-eyebrow">{format_category(character.category)}</p>
            <h3>{character.name}</h3>
            <span class={["status-pill", character.status == "live" && "completed"]}>
              {character.status_label}
            </span>
          </div>
        </article>
      </div>

      <div class="landing-banner-teaser-actions">
        <a
          href={if @authenticated, do: ~p"/forge", else: pull_cta_href()}
          class="landing-btn-primary"
        >
          {if @authenticated, do: "Open a pack", else: "Sign in to pull"}
        </a>
        <a href={~p"/marketplace"} class="landing-btn-ghost">Browse marketplace</a>
      </div>
    </section>
    """
  end

  attr :banner, :map, required: true
  attr :avatars, :list, required: true
  attr :filtered_count, :integer, default: 0
  attr :display_limit, :integer, default: 6
  attr :category_tabs, :list, required: true
  attr :stock_tabs, :list, required: true
  attr :selected_category, :string, required: true
  attr :selected_stock, :string, required: true
  attr :stats, :map, default: nil
  attr :authenticated, :boolean, default: false

  def preview_banner(assigns) do
    ~H"""
    <section id="showroom-grid" class="landing-preview-banner landing-shell">
      <div class="landing-preview-banner-head">
        <div>
          <p class="landing-section-kicker">🎴 ALL COLLECTIONS</p>
          <h2 class="landing-section-title">{@banner.headline}</h2>
          <p class="landing-section-copy">
            {@banner.subheadline} Browse portrait previews from every collection in the catalog.
          </p>
          <.live_stats_strip :if={@stats} stats={@stats} />
        </div>
      </div>

      <div class="landing-sort-tabs" role="tablist" aria-label="Filter by stock status">
        <button
          :for={{id, label} <- @stock_tabs}
          type="button"
          phx-click="set_preview_stock"
          phx-value-stock={id}
          class={["landing-sort-tab", @selected_stock == id && "active"]}
          role="tab"
          aria-selected={@selected_stock == id}
        >
          {label}
        </button>
      </div>

      <div class="landing-style-tabs" role="tablist" aria-label="Filter by collection category">
        <button
          :for={{id, label} <- @category_tabs}
          type="button"
          phx-click="set_preview_category"
          phx-value-category={id}
          class={["landing-style-tab", @selected_category == id && "active"]}
          role="tab"
          aria-selected={@selected_category == id}
        >
          {label}
        </button>
      </div>

      <%= if @avatars == [] do %>
        <div class="landing-empty">
          <div class="landing-empty-icon">🎴</div>
          <h3>No Previews in This Filter</h3>
          <p>Try another stock filter or collection category to see portrait previews.</p>
          <button type="button" phx-click="reset_preview_filters" class="landing-reset-btn">
            Reset filters
          </button>
        </div>
      <% else %>
        <p :if={@filtered_count > @display_limit} class="landing-preview-truncated" role="status">
          Showing {@display_limit} of {@filtered_count} collections —
          <a href={~p"/collections"} class="gacha-inline-link">browse all with pagination</a>.
        </p>

        <div class="landing-preview-carousel" tabindex="0" aria-label="Avatar preview carousel">
          <article :for={avatar <- @avatars} class="landing-preview-card">
            <div class="landing-preview-media">
              <img
                :if={avatar.image_url}
                src={avatar.image_url}
                alt={avatar.name}
                loading="lazy"
              />
              <div :if={is_nil(avatar.image_url)} class="rotation-card-placeholder" aria-hidden="true" />
              <span class={["landing-preview-badge", preview_badge_class(avatar)]}>
                {avatar.status_label}
              </span>
            </div>
            <div class="landing-preview-body">
              <p class="marketplace-card-eyebrow">{format_category(avatar.category)}</p>
              <h3>{avatar.name}</h3>
              <p class="landing-preview-stock">{avatar.stock_label}</p>
              <a href={~p"/marketplace/characters/#{avatar.id}"} class="gacha-inline-link">
                View collection →
              </a>
            </div>
          </article>
        </div>
      <% end %>

      <div class="landing-preview-actions">
        <a
          href={if @authenticated, do: ~p"/forge", else: pull_cta_href()}
          class="landing-btn-primary"
        >
          {if @authenticated, do: "Open a pack", else: "Sign in to pull"}
        </a>
        <a href={~p"/collections"} class="landing-btn-ghost">Browse all collections</a>
      </div>
    </section>
    """
  end

  attr :active, :string, required: true

  def case_filter_tabs(assigns) do
    ~H"""
    <div class="gacha-filter-tabs" role="tablist" aria-label="Filter cases">
      <button
        :for={{id, label} <- case_filters()}
        type="button"
        phx-click="filter_cases"
        phx-value-filter={id}
        class={["gacha-filter-tab", @active == id && "gacha-filter-tab-active"]}
        role="tab"
        aria-selected={@active == id}
      >
        {label}
      </button>
    </div>
    """
  end

  defp case_filters do
    [
      {"all", "All cases"},
      {"available", "Available"},
      {"sold_out", "Sold out"}
    ]
  end

  attr :character, :map, required: true
  attr :watched, :boolean, default: false

  def featured_card(assigns) do
    ~H"""
    <article class={["rotation-banner-card", card_class(@character)]}>
      <div class="rotation-card-media">
        <img
          :if={@character.image_url}
          src={@character.image_url}
          alt={@character.name}
          loading="lazy"
        />
        <div :if={is_nil(@character.image_url)} class="rotation-card-placeholder" aria-hidden="true" />
        <span class={["rotation-card-badge", badge_class(@character)]}>{@character.status_label}</span>
      </div>
      <div class="rotation-card-body">
        <p class="marketplace-card-eyebrow">{format_category(@character.category)}</p>
        <h3>{@character.name}</h3>
        <p class="case-progress">{@character.stock_label}</p>
        <div class="progress-bar" aria-hidden="true">
          <div class="progress-fill" style={"width: #{@character.stock_percent}%"} />
        </div>
        <div class="rotation-card-actions">
          <a href={~p"/marketplace/characters/#{@character.id}"} class="gacha-inline-link">
            View marketplace
          </a>
          <.watch_button character_id={@character.id} watched={@watched} />
        </div>
      </div>
    </article>
    """
  end

  attr :characters, :list, required: true
  attr :label, :string, default: "Up next"

  def upcoming_strip(assigns) do
    ~H"""
    <section :if={@characters != []} class="panel rotation-upcoming">
      <div class="rotation-upcoming-head">
        <h2>{@label}</h2>
        <p class="gacha-hint">These collections join the featured banner when the timer resets.</p>
      </div>
      <div class="rotation-upcoming-grid">
        <article :for={character <- @characters} class="rotation-upcoming-card">
          <div class="rotation-upcoming-media">
            <img
              :if={character.image_url}
              src={character.image_url}
              alt={character.name}
              loading="lazy"
            />
            <div :if={is_nil(character.image_url)} class="rotation-card-placeholder" aria-hidden="true" />
          </div>
          <div>
            <p class="marketplace-card-eyebrow">{format_category(character.category)}</p>
            <h3>{character.name}</h3>
            <span class="status-pill">{character.status_label}</span>
          </div>
        </article>
      </div>
    </section>
    """
  end

  attr :schedule, :list, required: true

  def rotation_schedule(assigns) do
    ~H"""
    <section class="panel rotation-schedule">
      <h2>Rotation schedule</h2>
      <p class="gacha-hint">Every collection gets a turn on the featured banner. The lineup loops automatically.</p>
      <ol class="rotation-schedule-list">
        <li
          :for={entry <- @schedule}
          class={["rotation-schedule-item", entry.active && "rotation-schedule-item-active"]}
        >
          <span class="rotation-schedule-label">{entry.cycle_label}</span>
          <span class="rotation-schedule-names">{Enum.join(entry.character_names, " · ")}</span>
          <span class={["status-pill", entry.active && "completed"]}>{entry.starts_in_label}</span>
        </li>
      </ol>
    </section>
    """
  end

  defp watchlist_tab_label(0), do: "Watchlist"
  defp watchlist_tab_label(count), do: "Watchlist (#{count} available)"

  attr :time, :map, required: true
  attr :ends_at, :string, default: nil
  attr :starts_at, :string, default: nil
  attr :label, :string, default: "Ends in"
  attr :suffix, :string, default: "main"

  def countdown_timer(assigns) do
    ~H"""
    <div
      id={"gacha-banner-countdown-#{@suffix}"}
      class="rotation-timer"
      aria-live="polite"
      phx-hook={if @ends_at, do: "GachaBannerCountdown"}
      data-ends-at={@ends_at}
      data-starts-at={@starts_at}
    >
      <span class="rotation-timer-label">{@label}</span>
      <div id={"gacha-banner-countdown-face-#{@suffix}"} phx-update="ignore">
        <div class="rotation-countdown">
          <span data-countdown-part="days" class="rotation-countdown-part" hidden={@time.days == 0}>
            <strong>{pad(@time.days)}</strong>
            <small>days</small>
          </span>
          <span data-countdown-part="hours" class="rotation-countdown-part">
            <strong>{pad(@time.hours)}</strong>
            <small>hrs</small>
          </span>
          <span data-countdown-part="minutes" class="rotation-countdown-part">
            <strong>{pad(@time.minutes)}</strong>
            <small>min</small>
          </span>
          <span data-countdown-part="seconds" class="rotation-countdown-part">
            <strong>{pad(@time.seconds)}</strong>
            <small>sec</small>
          </span>
        </div>
        <span class="rotation-timer-compact" data-countdown-part="compact">{@time.compact_label}</span>
        <div :if={@starts_at} class="rotation-timer-progress" aria-hidden="true">
          <div class="rotation-timer-progress-fill" data-countdown-part="progress"></div>
        </div>
      </div>
    </div>
    """
  end

  def how_it_works(assigns) do
    ~H"""
    <details class="panel gacha-faq">
      <summary>How the Forge works</summary>
      <ol class="gacha-faq-list">
        <li>
          <strong>All collections</strong> — Every character collection is always visible. Open packs from
          any collection that still has stock.
        </li>
        <li>
          <strong>Sealed cases</strong> — Each character has a fixed number of cards in its case. Opening a
          pack uses one card from that case.
        </li>
        <li>
          <strong>Sold out</strong> — When a case is fully opened, it stays in the catalog marked as sold out.
          Browse <a href={~p"/forge/cases"}>All cases</a> to see what's still available.
        </li>
        <li>
          <strong>Watchlist</strong> — Tap ☆ Watch on any case to save it to your watchlist.
        </li>
      </ol>
    </details>
    """
  end

  defp card_class(%{status: "sold_out"}), do: "rotation-banner-card-exhausted"
  defp card_class(_), do: nil

  defp badge_class(%{status: "live"}), do: "rotation-card-badge-live"
  defp badge_class(%{status: "sold_out"}), do: "rotation-card-badge-sold"
  defp badge_class(_), do: "rotation-card-badge-wait"

  defp preview_badge_class(%{status: "live"}), do: "landing-preview-badge-live"
  defp preview_badge_class(%{status: "sold_out"}), do: "landing-preview-badge-sold"
  defp preview_badge_class(%{status: "upcoming"}), do: "landing-preview-badge-upcoming"
  defp preview_badge_class(_), do: "landing-preview-badge-wait"

  defp pad(value), do: value |> Integer.to_string() |> String.pad_leading(2, "0")

  defp format_category(category) when is_binary(category) do
    category |> String.replace("_", " ") |> String.capitalize()
  end

  defp pull_cta_href, do: AuthReturnTo.sign_in_href("/forge")
end
