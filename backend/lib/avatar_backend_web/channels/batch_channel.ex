defmodule AvatarBackendWeb.BatchChannel do
  @moduledoc """
  Realtime channel for a batch ("batch:{batch_id}"). Phoenix owns batch data, so
  authorization is a direct ownership check (the batch must belong to the socket's
  Firebase UID). After joining, batch lifecycle events broadcast to the topic are
  auto-forwarded to the client.
  """
  use Phoenix.Channel

  alias AvatarBackend.Batches

  @impl true
  def join("batch:" <> batch_id, _params, socket) when batch_id != "" do
    if Batches.owner?(batch_id, socket.assigns.firebase_uid) do
      {:ok, assign(socket, :batch_id, batch_id)}
    else
      {:error, %{reason: "unauthorized"}}
    end
  end

  def join(_topic, _params, _socket), do: {:error, %{reason: "unauthorized"}}
end
