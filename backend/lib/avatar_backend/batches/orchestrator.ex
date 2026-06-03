defmodule AvatarBackend.Batches.Orchestrator do
  @moduledoc """
  Per-batch orchestration process and the single source of truth for a batch's
  progress. One process per active batch, registered by batch id and supervised
  by a `DynamicSupervisor`.

  Responsibilities: flip the batch to running, hand jobs to the `Scheduler`,
  process worker callbacks (started/completed/failed) idempotently, update counts
  and persistence, broadcast PubSub events, handle cancellation, and stop once the
  batch finishes. It never performs image generation.
  """
  use GenServer, restart: :temporary

  require Logger

  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.{AvatarJob, Batch, Scheduler}
  alias AvatarBackend.{CloudTasks, Events}

  def start_link({%Batch{} = batch, jobs}) do
    GenServer.start_link(__MODULE__, {batch, jobs}, name: via(batch.id))
  end

  def via(batch_id), do: {:via, Registry, {AvatarBackend.Batches.Registry, batch_id}}

  @doc "Reports a worker event for a job. Event is :started | :completed | :failed."
  def report(pid, job_id, event, attrs), do: GenServer.call(pid, {:report, job_id, event, attrs})

  @doc "Cancels the batch: drops pending jobs, cancels dispatched tasks, leaves running jobs."
  def cancel(pid), do: GenServer.call(pid, :cancel)

  @impl true
  def init({batch, jobs}) do
    statuses = Map.new(jobs, fn %AvatarJob{} = job -> {job.id, job.status} end)
    {:ok, %{batch: batch, statuses: statuses, notified_tiers: MapSet.new()}, {:continue, {:start, jobs}}}
  end

  @impl true
  def handle_continue({:start, jobs}, state) do
    batch =
      state.batch
      |> reconcile_counts(jobs)
      |> Map.put(:status, :running)

    persist_batch(batch)
    broadcast(batch, "batch_started", Batch.to_map(batch))

    jobs
    |> Enum.filter(&AvatarJob.in_flight?/1)
    |> Scheduler.restore_in_flight()

    jobs = activate_recoverable_children(jobs)

    entries =
      jobs
      |> Enum.filter(&(&1.status == :pending))
      |> Enum.map(fn %AvatarJob{} = job -> %{job_id: job.id, user_id: job.user_id} end)

    Scheduler.enqueue(entries)

    {:noreply, %{state | batch: batch}}
  end

  @impl true
  def handle_call({:report, job_id, event, attrs}, _from, state) do
    case Map.get(state.statuses, job_id) do
      nil ->
        {:reply, {:error, :unknown_job}, state}

      status when status in [:completed, :failed, :cancelled] ->
        # Idempotent: ignore duplicate/late terminal callbacks (Cloud Tasks may retry).
        {:reply, {:ok, :ignored}, state}

      _ ->
        state = apply_event(state, job_id, event, attrs)
        reply_or_finish(state)
    end
  end

  def handle_call(:cancel, _from, state) do
    jobs = Batches.store_impl().list_jobs(state.batch.id)
    # Drop every still-queued job up front so slot releases below cannot cause
    # this batch's pending jobs to be dispatched mid-cancellation.
    Scheduler.remove(Enum.map(jobs, & &1.id))
    state = Enum.reduce(jobs, state, &cancel_job(&2, &1))

    batch = %{state.batch | status: :cancelled}
    persist_batch(batch)
    payload = Batches.batch_progress_payload(batch)
    broadcast_terminal(batch, "batch_cancelled", payload)

    {:stop, :normal, {:ok, batch}, %{state | batch: batch}}
  end

  # --- event application -------------------------------------------------------

  defp apply_event(state, job_id, :started, _attrs) do
    {:ok, job} = Batches.store_impl().update_job(job_id, %{status: :running})
    broadcast(state.batch, "avatar_started", AvatarJob.to_map(job))
    %{state | statuses: Map.put(state.statuses, job_id, :running)}
  end

  defp apply_event(state, job_id, :completed, attrs) do
    image_url = Map.get(attrs, "imageUrl") || Map.get(attrs, :image_url)

    {:ok, job} =
      Batches.store_impl().update_job(job_id, %{status: :completed, image_url: image_url})

    batch = %{state.batch | completed_jobs: state.batch.completed_jobs + 1}
    persist_counts(batch)

    broadcast(batch, "avatar_completed", AvatarJob.to_map(job))
    broadcast_progress(batch)
    Scheduler.done(job)

    state = %{state | batch: batch, statuses: Map.put(state.statuses, job_id, :completed)}

    state =
      if image_url_present?(image_url) do
        activate_child_jobs(state, job, image_url)
      else
        fail_waiting_children(state, job.id, "parent generation completed without an image")
      end

    maybe_notify_tier_completed(state, job)
  end

  defp apply_event(state, job_id, :failed, attrs) do
    error = Map.get(attrs, "error") || Map.get(attrs, :error) || "generation failed"
    {:ok, job} = Batches.store_impl().update_job(job_id, %{status: :failed, error: error})

    batch = %{state.batch | failed_jobs: state.batch.failed_jobs + 1}
    persist_counts(batch)

    broadcast(batch, "avatar_failed", AvatarJob.to_map(job))
    broadcast_progress(batch)
    Scheduler.done(job)

    state = %{state | batch: batch, statuses: Map.put(state.statuses, job_id, :failed)}
    state = fail_waiting_children(state, job.id, "parent generation failed")
    maybe_notify_tier_completed(state, job)
  end

  defp activate_recoverable_children(jobs) do
    completed_by_id =
      jobs
      |> Enum.filter(&(&1.status == :completed and image_url_present?(&1.image_url)))
      |> Map.new(fn job -> {job.id, job.image_url} end)

    Enum.map(jobs, fn
      %AvatarJob{status: :waiting, parent_job_id: parent_id} = job
      when is_map_key(completed_by_id, parent_id) ->
        {:ok, updated} =
          Batches.store_impl().update_job(job.id, %{
            status: :pending,
            reference_image: Map.fetch!(completed_by_id, parent_id)
          })

        updated

      job ->
        job
    end)
  end

  defp activate_child_jobs(state, %AvatarJob{} = parent, image_url) do
    children =
      parent.batch_id
      |> Batches.store_impl().list_jobs()
      |> Enum.filter(&(&1.status == :waiting and &1.parent_job_id == parent.id))

    {state, entries} =
      Enum.reduce(children, {state, []}, fn child, {state, entries} ->
        {:ok, updated} =
          Batches.store_impl().update_job(child.id, %{
            status: :pending,
            reference_image: image_url
          })

        broadcast(state.batch, "avatar_queued", AvatarJob.to_map(updated))

        {%{state | statuses: Map.put(state.statuses, child.id, :pending)},
         [%{job_id: child.id, user_id: child.user_id} | entries]}
      end)

    Scheduler.enqueue(Enum.reverse(entries))
    state
  end

  defp fail_waiting_children(state, parent_job_id, error) do
    children =
      state.batch.id
      |> Batches.store_impl().list_jobs()
      |> Enum.filter(&(&1.status == :waiting and &1.parent_job_id == parent_job_id))

    Enum.reduce(children, state, fn child, state ->
      {:ok, updated} = Batches.store_impl().update_job(child.id, %{status: :failed, error: error})
      batch = %{state.batch | failed_jobs: state.batch.failed_jobs + 1}
      persist_counts(batch)
      broadcast(batch, "avatar_failed", AvatarJob.to_map(updated))
      broadcast_progress(batch)
      %{state | batch: batch, statuses: Map.put(state.statuses, child.id, :failed)}
    end)
  end

  defp reply_or_finish(state) do
    if Batch.finished?(state.batch) do
      batch = %{state.batch | status: finished_status(state.batch)}
      persist_batch(batch)
      event = if batch.status == :failed, do: "batch_failed", else: "batch_completed"
      payload = Batches.batch_progress_payload(batch)
      broadcast_terminal(batch, event, payload)
      {:stop, :normal, {:ok, batch}, %{state | batch: batch}}
    else
      {:reply, {:ok, state.batch}, state}
    end
  end

  defp maybe_notify_tier_completed(state, %AvatarJob{kind: :edit} = job) do
    tier = job.style_tier || 1

    if MapSet.member?(state.notified_tiers, tier) do
      state
    else
      tier_jobs =
        state.batch.id
        |> Batches.store_impl().list_jobs()
        |> Enum.filter(fn entry ->
          entry.kind == :edit and (entry.style_tier || 1) == tier
        end)

      if tier_jobs != [] and Enum.all?(tier_jobs, &terminal_job?/1) do
        payload = Batches.collection_tier_completed_payload(state.batch, tier)
        broadcast_terminal(state.batch, "collection_tier_completed", payload)
        %{state | notified_tiers: MapSet.put(state.notified_tiers, tier)}
      else
        state
      end
    end
  end

  defp maybe_notify_tier_completed(state, _job), do: state

  defp terminal_job?(job), do: job.status in [:completed, :failed, :cancelled]

  defp finished_status(%Batch{total_jobs: total, failed_jobs: failed})
       when failed >= total and total > 0,
       do: :failed

  defp finished_status(_batch), do: :completed

  # --- cancellation ------------------------------------------------------------

  defp cancel_job(state, %AvatarJob{status: :pending} = job) do
    Batches.store_impl().update_job(job.id, %{status: :cancelled})
    bump_cancelled(state, job.id)
  end

  defp cancel_job(state, %AvatarJob{status: :waiting} = job) do
    Batches.store_impl().update_job(job.id, %{status: :cancelled})
    bump_cancelled(state, job.id)
  end

  defp cancel_job(state, %AvatarJob{status: :dispatched} = job) do
    CloudTasks.cancel(job.task_name)
    Scheduler.done(job)
    Batches.store_impl().update_job(job.id, %{status: :cancelled})
    bump_cancelled(state, job.id)
  end

  # Running or already-terminal jobs are left untouched.
  defp cancel_job(state, _job), do: state

  defp bump_cancelled(state, job_id) do
    batch = %{state.batch | cancelled_jobs: state.batch.cancelled_jobs + 1}
    %{state | batch: batch, statuses: Map.put(state.statuses, job_id, :cancelled)}
  end

  defp reconcile_counts(%Batch{} = batch, jobs) do
    %{
      batch
      | completed_jobs: count_existing(jobs, :completed),
        failed_jobs: count_existing(jobs, :failed),
        cancelled_jobs: count_existing(jobs, :cancelled)
    }
  end

  defp count_existing(jobs, status), do: Enum.count(jobs, &(&1.status == status))

  defp image_url_present?(value) when is_binary(value), do: String.trim(value) != ""
  defp image_url_present?(_value), do: false

  # --- persistence / broadcasting ---------------------------------------------

  defp persist_batch(batch) do
    Batches.store_impl().update_batch(batch.id, %{
      status: batch.status,
      completed_jobs: batch.completed_jobs,
      failed_jobs: batch.failed_jobs,
      cancelled_jobs: batch.cancelled_jobs
    })
  end

  defp persist_counts(batch) do
    Batches.store_impl().update_batch(batch.id, %{
      completed_jobs: batch.completed_jobs,
      failed_jobs: batch.failed_jobs,
      cancelled_jobs: batch.cancelled_jobs
    })
  end

  defp broadcast_progress(batch), do: broadcast(batch, "batch_progress", Batches.batch_progress_payload(batch))

  defp broadcast_terminal(batch, event, payload) do
    broadcast(batch, event, payload)
    Batches.deliver_batch_webhook(batch, event, payload)
  end

  defp broadcast(batch, event, payload) do
    Events.broadcast(Events.batch_topic(batch.id), event, payload)
    Events.broadcast(Events.user_topic(batch.user_id), event, payload)
  end
end
