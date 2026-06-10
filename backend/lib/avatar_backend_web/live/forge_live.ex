defmodule AvatarBackendWeb.ForgeLive do
  use AvatarBackendWeb, :live_view

  alias AvatarBackend.Gacha

  @rotation_tick_ms 1_000

  @impl true
  def mount(_params, _session, socket) do
    if connected?(socket), do: schedule_rotation_tick()

    {:ok, assign_forge(socket)}
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="gacha">
      <h1>Gacha Forge</h1>
      <p class="lead">
        Each base character ships as a sealed booster case —
        {@stats.booster_case.boxes_per_case} boxes ×
        {@stats.booster_case.packs_per_box} packs ×
        {@stats.booster_case.cards_per_pack} cards =
        {@stats.booster_case.total_cards} pulls per character.
        Only {@banner.per_cycle} featured collections are live per rotation.
      </p>

      <section :if={@banner} class="panel rotation-banner">
        <div class="rotation-banner-head">
          <div>
            <span class="gacha-label">Featured rotation</span>
            <h2>Live collections · cycle {@banner.cycle_index + 1} of {@banner.cycle_total}</h2>
          </div>
          <div class="rotation-timer" aria-live="polite">
            <span class="rotation-timer-label">Rotates in</span>
            <strong>{@banner.time_remaining_label}</strong>
          </div>
        </div>

        <div class="rotation-banner-grid">
          <article
            :for={character <- @banner.characters}
            class={["rotation-banner-card", character.exhausted && "rotation-banner-card-exhausted"]}
          >
            <p class="marketplace-card-eyebrow">{format_category(character.category)}</p>
            <h3>{character.name}</h3>
            <p class="case-progress">
              {character.remaining} / {character.capacity} cards left
            </p>
            <span :if={character.exhausted} class="status-pill cancelled">case empty</span>
            <span :if={not character.exhausted} class="status-pill completed">live now</span>
          </article>
        </div>

        <p class="gacha-hint rotation-banner-foot">
          Opens from these {@banner.per_cycle} characters only until the timer expires.
        </p>
      </section>

      <section class="panel gacha-machine">
        <div class="gacha-window">
          <span class="gacha-label">Sealed inventory</span>
          <p class="gacha-pool">
            {@stats.remaining_collectibles} of {@stats.total_collectibles} cards remaining
          </p>
          <p class="gacha-hint">
            {@stats.total_characters} characters · {@stats.variations_per_character} print runs each ·
            {@stats.booster_case.total_packs} packs per case
          </p>
        </div>

        <div :if={@stats.categories != []} class="category-grid">
          <article :for={category <- @stats.categories} class="category-card">
            <h3>{category.name}</h3>
            <p>{category.remaining} / {category.total} cards left</p>
            <p class="job-subtitle">{category.characters} cases · {category.variations_per_character} vars</p>
          </article>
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
      </section>

      <section :if={@stats.characters != []} class="panel">
        <h2>All character cases</h2>
        <div class="case-grid">
          <article
            :for={character <- @stats.characters}
            class={[
              "case-card",
              character.exhausted && "case-card-exhausted",
              featured?(@banner, character.id) && "case-card-featured"
            ]}
          >
            <div class="case-card-head">
              <h3>{character.name}</h3>
              <span :if={featured?(@banner, character.id)} class="status-pill completed">featured</span>
              <span :if={character.exhausted} class="status-pill cancelled">case empty</span>
              <span :if={not character.exhausted and not featured?(@banner, character.id)} class="status-pill">waiting</span>
            </div>
            <p class="job-subtitle">{format_category(character.category)}</p>
            <p class="case-progress">
              {character.remaining} / {character.capacity} cards ·
              {character.packs_remaining} / {character.packs_total} packs left
            </p>
            <div class="progress-bar" aria-hidden="true">
              <div
                class="progress-fill"
                style={"width: #{case_progress_percent(character)}%"}
              />
            </div>
          </article>
        </div>
      </section>

      <section :if={@collection != []} class="panel">
        <h2>Your pulls</h2>
        <div class="collection-list">
          <article :for={entry <- @collection} class="collection-item">
            <div>
              <p class="job-name">{entry.display_name || entry.character_name}</p>
              <p class="job-subtitle">{entry.character_name} · {entry.variation_name}</p>
            </div>
            <span class="status-pill completed">collected</span>
          </article>
        </div>
      </section>
    </div>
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
  def handle_info(:rotation_tick, socket) do
    schedule_rotation_tick()

    {:noreply, assign_forge(socket)}
  end

  defp assign_forge(socket, opts \\ []) do
    pulling = Keyword.get(opts, :pulling, Map.get(socket.assigns, :pulling, false))
    banner = load_banner()

    socket
    |> assign(
      page_title: "Gacha Forge",
      pulling: pulling,
      stats: Gacha.stats(),
      collection: Gacha.collection(Map.get(socket.assigns, :user_id)),
      banner: banner
    )
  end

  defp load_banner do
    case Gacha.rotation_banner() do
      {:ok, banner} -> banner
      _ -> nil
    end
  end

  defp schedule_rotation_tick do
    Process.send_after(self(), :rotation_tick, @rotation_tick_ms)
  end

  defp can_pull?(%{remaining_collectibles: remaining}, banner)
       when is_integer(remaining) and remaining > 0 do
    banner != nil and Enum.any?(banner.characters, &(not &1.exhausted))
  end

  defp can_pull?(_, _), do: false

  defp featured?(nil, _id), do: false

  defp featured?(%{active_character_ids: ids}, id) when is_list(ids), do: id in ids

  defp pull_label(true, _, _), do: "Opening pack…"

  defp pull_label(_, %{remaining_collectibles: 0}, _), do: "All cases empty"

  defp pull_label(_, _, nil), do: "Open pack"

  defp pull_label(_, _, %{characters: chars}) do
    if Enum.any?(chars, &(not &1.exhausted)) do
      "Open pack"
    else
      "Featured rotation sold out"
    end
  end

  defp pull_error(:rotation_exhausted),
    do: "Featured rotation cases are empty — wait for the next cycle"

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
