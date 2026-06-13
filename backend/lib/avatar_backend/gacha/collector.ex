defmodule AvatarBackend.Gacha.Collector do
  @moduledoc """
  Watches gacha batch topics and finalizes or releases registry claims.
  """
  use GenServer

  alias AvatarBackend.Batches
  alias AvatarBackend.Events
  alias AvatarBackend.Gacha
  alias AvatarBackend.Gacha.{Broadcasts, Registry}

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc "Subscribes to realtime updates for a gacha batch."
  def watch(batch_id) when is_binary(batch_id) do
    GenServer.cast(__MODULE__, {:watch, batch_id})
  end

  @impl true
  def init(_opts), do: {:ok, %{watched: MapSet.new()}}

  @impl true
  def handle_cast({:watch, batch_id}, state) do
    if MapSet.member?(state.watched, batch_id) do
      {:noreply, state}
    else
      Events.subscribe(Events.batch_topic(batch_id))
      {:noreply, %{state | watched: MapSet.put(state.watched, batch_id)}}
    end
  end

  @impl true
  def handle_info(%Phoenix.Socket.Broadcast{topic: topic, event: event}, state) do
    batch_id = batch_id_from_topic(topic)

    case event do
      "batch_completed" -> finalize_batch(batch_id)
      "batch_failed" -> handle_batch_failed(batch_id)
      "batch_cancelled" -> handle_batch_failed(batch_id)
      _ -> :ok
    end

    {:noreply, update_watched(state, batch_id, event)}
  end

  def handle_info(_message, state), do: {:noreply, state}

  defp finalize_batch(batch_id) do
    image_url =
      batch_id
      |> Batches.list_jobs()
      |> Enum.find_value(fn job ->
        if job.status == :completed and is_binary(job.image_url) and job.image_url != "" do
          job.image_url
        end
      end)

    if is_binary(image_url) do
      :ok = Registry.finalize(batch_id, image_url)

      case Registry.get_by_batch(batch_id) do
        %{status: :collected} = entry -> Broadcasts.pull_collected(entry)
        _ -> :ok
      end
    else
      Registry.release(batch_id)
      Gacha.refund_failed_pull(batch_id)
    end
  end

  defp handle_batch_failed(batch_id) do
    Registry.release(batch_id)
    Gacha.refund_failed_pull(batch_id)
  end

  defp batch_id_from_topic("batch:" <> batch_id), do: batch_id
  defp batch_id_from_topic(_), do: nil

  defp update_watched(state, batch_id, event)
       when event in ["batch_completed", "batch_failed", "batch_cancelled"] do
    %{state | watched: MapSet.delete(state.watched, batch_id)}
  end

  defp update_watched(state, _batch_id, _event), do: state
end
