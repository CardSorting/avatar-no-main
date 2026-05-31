defmodule AvatarBackendWeb.UserChannel do
  @moduledoc """
  Per-user realtime channel ("user:{uid}").

  Authorized purely from the verified socket identity: a client may only join the
  topic matching its own Firebase UID. No Firestore round-trip is needed, so this
  channel is usable immediately.

  Events broadcast via `AvatarBackend.Events.broadcast/3` to "user:{uid}" are
  auto-forwarded to the client, so no `handle_in/3` or `handle_info/2` is needed.
  """
  use Phoenix.Channel

  @impl true
  def join("user:" <> uid, _params, socket) do
    if uid == socket.assigns.firebase_uid do
      {:ok, socket}
    else
      {:error, %{reason: "unauthorized"}}
    end
  end

  def join(_topic, _params, _socket), do: {:error, %{reason: "unauthorized"}}
end
