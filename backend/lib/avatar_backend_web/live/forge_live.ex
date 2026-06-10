defmodule AvatarBackendWeb.ForgeLive do
  use AvatarBackendWeb, :live_view

  alias AvatarBackend.Gacha

  @impl true
  def mount(_params, _session, socket) do
    {:ok,
     assign(socket,
       page_title: "Gacha Forge",
       pulling: false,
       stats: Gacha.stats(),
       collection: Gacha.collection()
     )}
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="gacha">
      <h1>Gacha Forge</h1>
      <p class="lead">
        Every base character has {@stats.variations_per_character}+ style variations. Each variation can be collected once globally — one owner per character look.
      </p>

      <section class="panel gacha-machine">
        <div class="gacha-window">
          <span class="gacha-label">Lootbox</span>
          <p class="gacha-pool">
            {@stats.remaining_collectibles} of {@stats.total_collectibles} collectibles remaining
          </p>
          <p class="gacha-hint">
            {@stats.total_characters} base characters · {@stats.variations_per_character} variations each
          </p>
        </div>

        <div :if={@stats.categories != []} class="category-grid">
          <article :for={category <- @stats.categories} class="category-card">
            <h3>{category.name}</h3>
            <p>{category.remaining} / {category.total} left</p>
            <p class="job-subtitle">{category.characters} bases · {category.variations_per_character} vars</p>
          </article>
        </div>

        <div class="actions">
          <.button
            type="button"
            phx-click="pull"
            disabled={@pulling or @stats.remaining_collectibles == 0}
            class="btn-gacha"
          >
            {pull_label(@pulling, @stats.remaining_collectibles)}
          </.button>
        </div>
      </section>

      <section :if={@collection != []} class="panel">
        <h2>Collected</h2>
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
         |> assign(pulling: false, stats: Gacha.stats(), collection: Gacha.collection())
         |> put_flash(:info, "Claimed #{pull.display_name}")
         |> push_navigate(to: ~p"/batches/#{batch.id}")}

      {:error, reason} ->
        {:noreply,
         socket
         |> assign(pulling: false, stats: Gacha.stats())
         |> put_flash(:error, pull_error(reason))}
    end
  end

  defp pull_label(true, _), do: "Rolling…"
  defp pull_label(_, 0), do: "Sold out"
  defp pull_label(_, _), do: "Pull"

  defp pull_error(:sold_out), do: "Every collectible has been claimed"
  defp pull_error(:catalog_not_found), do: "Gacha catalog is missing"
  defp pull_error(:invalid_catalog), do: "Gacha catalog is invalid"
  defp pull_error(:empty_catalog), do: "Gacha catalog has no characters"
  defp pull_error(:missing_character_image), do: "A character reference image is missing"
  defp pull_error(:already_claimed), do: "That collectible was just claimed by another pull"
  defp pull_error({:insufficient_variations, id, count}), do: "#{id} only has #{count} variations (need 8+)"
  defp pull_error(reason) when is_binary(reason), do: reason
  defp pull_error(reason), do: "Could not pull (#{inspect(reason)})"
end
