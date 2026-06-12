defmodule AvatarBackendWeb.BatchLive do
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents

  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.{AvatarJob, Batch}
  alias AvatarBackend.Events
  alias AvatarBackend.Gacha.Pulls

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

        {:ok,
         socket
         |> assign(:nav_active, :forge)
         |> assign(
           page_title: pull_title(pull, batch_id),
           batch_id: batch_id,
           batch: batch_payload(batch),
           jobs: jobs,
           pull: pull,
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
        <div class="batch-head">
          <h1 class="batch-title">
            {if @pull, do: @pull.display_name, else: "Batch #{@batch_id}"}
          </h1>
          <span class={"status-pill #{@batch["status"]}"}>{@batch["status"]}</span>
        </div>

        <p :if={@pull} class="lead">
          {@pull.character.name} styled as {pull_variation_name(@pull)}
        </p>
        <p :if={!@pull} class="lead">Live progress for queued avatar jobs.</p>

        <section class="panel">
          <div class="progress-bar" aria-label="Batch progress">
            <div class="progress-fill" style={"width: #{progress_pct(@batch)}%"} />
          </div>

          <div class="stats">
            <span>{@batch["completedJobs"]} completed</span>
            <span>{@batch["failedJobs"]} failed</span>
            <span>{@batch["cancelledJobs"]} cancelled</span>
            <span>{@batch["totalJobs"]} total</span>
          </div>

          <div :if={terminal?(@batch)} class="actions">
            <a href={~p"/forge"} class="btn btn-secondary">Pull again</a>
          </div>

          <div :if={!terminal?(@batch)} class="actions">
            <.button
              type="button"
              class="btn-danger"
              phx-click="cancel"
              disabled={@cancelling or @batch["status"] == "cancelled"}
            >
              {if @cancelling, do: "Cancelling…", else: "Cancel pull"}
            </.button>
            <a href={~p"/forge"} class="btn btn-secondary">Back</a>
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
         |> put_flash(:info, "Pull cancelled")}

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

  defp pull_variation_name(%{variation: %{name: name}}), do: name
  defp pull_variation_name(%{recipe: %{name: name}}), do: name
  defp pull_variation_name(_), do: "Variation"

  defp pull_title(%{display_name: name}, _batch_id), do: name
  defp pull_title(_pull, batch_id), do: "Batch #{batch_id}"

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
