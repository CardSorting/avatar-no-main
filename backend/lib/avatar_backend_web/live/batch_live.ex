defmodule AvatarBackendWeb.BatchLive do
  use AvatarBackendWeb, :live_view

  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.{AvatarJob, Batch}
  alias AvatarBackend.Events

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

        {:ok,
         socket
         |> assign(
           page_title: "Batch #{batch_id}",
           batch_id: batch_id,
           batch: batch_payload(batch),
           jobs: jobs,
           cancelling: false
         )}

      {:ok, _other} ->
        {:ok,
         socket
         |> put_flash(:error, "Forbidden")
         |> push_navigate(to: ~p"/")}

      :error ->
        {:ok,
         socket
         |> put_flash(:error, "Batch not found")
         |> push_navigate(to: ~p"/")}
    end
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div>
      <div style="display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
        <h1 style="margin: 0;">Batch {@batch_id}</h1>
        <span class={"status-pill #{@batch["status"]}"}>{@batch["status"]}</span>
      </div>

      <p class="lead">Live progress for queued avatar jobs.</p>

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
          <a href={~p"/"} class="btn btn-secondary">Back home</a>
        </div>

        <div :if={!terminal?(@batch)} class="actions">
          <.button
            type="button"
            class="btn-danger"
            phx-click="cancel"
            disabled={@cancelling or @batch["status"] == "cancelled"}
          >
            {if @cancelling, do: "Cancelling…", else: "Cancel batch"}
          </.button>
          <a href={~p"/"} class="btn btn-secondary">Back home</a>
        </div>
      </section>

      <section class="panel">
        <h2>Jobs</h2>
        <div :if={@jobs == []} class="empty">No jobs yet.</div>
        <div :if={@jobs != []} class="job-grid">
          <article :for={job <- @jobs} class="job-card" id={"job-#{job["id"]}"}>
            <img
              :if={job["imageUrl"]}
              src={job["imageUrl"]}
              alt={job["prompt"]}
              loading="lazy"
            />
            <div :if={!job["imageUrl"]} style="aspect-ratio: 1; background: #0b0d12;" />
            <div class="job-meta">
              <span class={"status-pill #{job["status"]}"}>{job["status"]}</span>
              <p class="prompt">{job["prompt"]}</p>
              <p :if={job["error"]} class="error-text" style="margin-top: 0.35rem;">
                {job["error"]}
              </p>
            </div>
          </article>
        </div>
      </section>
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
         |> put_flash(:info, "Batch cancelled")}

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
