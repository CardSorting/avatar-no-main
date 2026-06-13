defmodule AvatarBackendWeb.BatchLive do
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents

  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.{AvatarJob, Batch}
  alias AvatarBackend.Events
  alias AvatarBackend.Gacha
  alias AvatarBackend.Gacha.Pulls
  alias AvatarBackendWeb.{GachaComponents, MarketplaceComponents}
  alias AvatarBackend.Marketplace.Presenter

  @job_events ~w(avatar_started avatar_completed avatar_failed avatar_queued)
  @batch_events ~w(batch_progress batch_completed batch_failed batch_cancelled)

  @impl true
  def mount(%{"id" => batch_id}, _session, socket) do
    uid = socket.assigns.user_id

    case Batches.get_batch(batch_id) do
      {:ok, %Batch{user_id: ^uid} = batch} ->
        if connected?(socket) do
          Events.subscribe(Events.batch_topic(batch_id))
        end

        jobs = batch_id |> Batches.list_jobs() |> Enum.map(&AvatarJob.to_map/1)
        pull = Pulls.get(batch_id)
        batch_map = batch_payload(batch)

        {:ok,
         socket
         |> assign(:nav_active, :forge)
         |> assign(
           page_title: batch_page_title(pull, batch_id),
           batch_id: batch_id,
           batch: batch_map,
           jobs: jobs,
           pull: pull,
           pack_cost: pack_cost_for(pull),
           cancelling: false
         )}

      {:ok, _other} ->
        {:ok,
         socket
         |> put_flash(:error, "Forbidden")
         |> push_navigate(to: ~p"/forge")}

      :error ->
        {:ok,
         socket
         |> put_flash(:error, "Batch not found")
         |> push_navigate(to: ~p"/forge")}
    end
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="landing-page forge-page batch-page">
      <div class="landing-bg-radial"></div>
      <div class="landing-bg-grid"></div>

      <.landing_header authenticated={true} user_email={@user_email} />

      <div class="batch-main landing-shell">
        <MarketplaceComponents.breadcrumbs segments={batch_breadcrumb_segments(@pull)} />

        <section class="marketplace-page-hero forge-page-hero batch-page-hero">
          <p class="landing-section-kicker">🎴 FORGE</p>
          <h1 class="landing-section-title batch-title">
            {if @pull, do: @pull.display_name, else: "Pack opening"}
          </h1>
          <p :if={@pull} class="landing-section-copy">
            {@pull.character.name} styled as {pull_variation_name(@pull)}
          </p>
          <p class="landing-section-copy batch-progress-copy">{Presenter.batch_progress_copy(@batch)}</p>
        </section>

        <div :if={@pull && @pack_cost} class="forge-batch-receipt panel" role="status">
          <span class="marketplace-wallet-label">Receipt</span>
          <strong>{Presenter.batch_receipt_label(@pack_cost)}</strong>
        </div>

        <section class="panel batch-progress-panel">
          <div class="batch-head">
            <h2 class="batch-progress-heading">Progress</h2>
            <span class={"status-pill #{@batch["status"]}"}>{Presenter.batch_status_label(@batch)}</span>
          </div>

          <div class="progress-bar" aria-label="Batch progress">
            <div class="progress-fill" style={"width: #{progress_pct(@batch)}%"} />
          </div>

          <div class="stats">
            <span>{@batch["completedJobs"]} completed</span>
            <span>{@batch["failedJobs"]} failed</span>
            <span>{@batch["cancelledJobs"]} cancelled</span>
            <span>{@batch["totalJobs"]} total</span>
          </div>

          <p :if={refund_notice?(@batch)} class="batch-refund-note" role="status">
            {Presenter.batch_progress_copy(@batch)}
          </p>

          <div :if={terminal?(@batch)} class="actions batch-terminal-actions">
            <a href={~p"/forge"} class="btn btn-gacha">Open another pack</a>
            <a href={~p"/forge/collection"} class="btn btn-secondary">My avatars</a>
          </div>

          <div :if={!terminal?(@batch)} class="actions batch-active-actions">
            <.button
              type="button"
              class="btn-danger"
              phx-click="cancel"
              disabled={@cancelling or @batch["status"] == "cancelled"}
            >
              {if @cancelling, do: "Cancelling…", else: "Cancel pack"}
            </.button>
            <a href={~p"/forge/collection"} class="btn btn-secondary">My avatars</a>
            <a href={~p"/forge"} class="btn btn-secondary">Back to Forge</a>
          </div>
        </section>

        <section class="panel">
          <h2>{if @pull, do: "Reveal", else: "Jobs"}</h2>
          <div :if={@jobs == []} class="empty">Waiting to start…</div>
          <div :if={@jobs != []} class="job-grid">
            <article :for={job <- @jobs} class="job-card" id={"job-#{job["id"]}"}>
              <img
                :if={job["imageUrl"]}
                src={job["imageUrl"]}
                alt={job_label(@pull, job)}
                loading="lazy"
              />
              <div :if={!job["imageUrl"]} class="job-placeholder" />
              <div class="job-meta">
                <span class={"status-pill #{job["status"]}"}>{job["status"]}</span>
                <p class="job-name">{job_label(@pull, job)}</p>
                <p :if={@pull} class="job-subtitle">{@pull.character.name} · {pull_variation_name(@pull)}</p>
                <p :if={job["error"]} class="error-text" style="margin-top: 0.35rem;">
                  {job["error"]}
                </p>
              </div>
            </article>
          </div>
        </section>

        <GachaComponents.footer_help />
      </div>

      <.landing_footer authenticated={true} />
    </div>
    """
  end

  @impl true
  def handle_event("cancel", _params, socket) do
    uid = socket.assigns.user_id
    batch_id = socket.assigns.batch_id
    socket = assign(socket, cancelling: true)

    case Batches.cancel_batch(uid, batch_id) do
      {:ok, %Batch{} = batch} ->
        {:noreply,
         socket
         |> assign(batch: batch_payload(batch), cancelling: false)
         |> put_flash(:info, "Pack cancelled — credits were refunded if this was a Forge pull")}

      {:ok, _} ->
        {:noreply, assign(socket, cancelling: false)}

      {:error, :forbidden} ->
        {:noreply, put_flash(socket, :error, "Forbidden")}

      {:error, :not_found} ->
        {:noreply, put_flash(socket, :error, "Batch not found")}
    end
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{event: event, payload: payload}, socket)
      when event in @job_events do
    {:noreply, assign(socket, jobs: upsert_job(socket.assigns.jobs, payload))}
  end

  def handle_info(%Phoenix.Socket.Broadcast{event: event, payload: payload}, socket)
      when event in @batch_events do
    {:noreply, assign(socket, batch: payload, cancelling: false)}
  end

  def handle_info(_message, socket), do: {:noreply, socket}

  defp batch_breadcrumb_segments(%{display_name: name}) when is_binary(name) do
    [{"Home", ~p"/"}, {"Forge", ~p"/forge"}, {"Open packs", ~p"/forge"}, {name, nil}]
  end

  defp batch_breadcrumb_segments(_pull) do
    [{"Home", ~p"/"}, {"Forge", ~p"/forge"}, {"Pack opening", nil}]
  end

  defp batch_page_title(%{display_name: name}, _batch_id) when is_binary(name), do: "#{name} · Forge"
  defp batch_page_title(_pull, batch_id), do: "Pack opening · #{batch_id}"

  defp pack_cost_for(%{cost: cost}) when is_integer(cost) and cost > 0, do: cost
  defp pack_cost_for(_), do: Gacha.pack_cost()

  defp refund_notice?(%{"status" => status}) when status in ["failed", "cancelled"], do: true
  defp refund_notice?(_), do: false

  defp pull_variation_name(%{variation: %{name: name}}), do: name
  defp pull_variation_name(%{recipe: %{name: name}}), do: name
  defp pull_variation_name(_), do: "Variation"

  defp job_label(%{display_name: name}, _job), do: name
  defp job_label(_pull, %{"prompt" => prompt}) when is_binary(prompt), do: prompt
  defp job_label(_pull, _job), do: "Avatar"

  defp batch_payload(%Batch{} = batch) do
    batch
    |> Batch.to_map()
    |> Batches.enrich_batch_map(batch.id)
  end

  defp progress_pct(%{"progress" => progress}) when is_number(progress),
    do: round(progress * 100)

  defp progress_pct(_batch), do: 0

  defp terminal?(batch) do
    batch["status"] in ["completed", "failed", "cancelled"]
  end

  defp upsert_job(jobs, %{"id" => id} = job_map) do
    case Enum.find_index(jobs, &(&1["id"] == id)) do
      nil -> jobs ++ [job_map]
      index -> List.replace_at(jobs, index, job_map)
    end
  end
end
