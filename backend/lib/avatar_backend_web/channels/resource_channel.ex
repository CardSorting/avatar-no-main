defmodule AvatarBackendWeb.ResourceChannel do
  @moduledoc """
  Realtime channel for owned resources: "generation:{id}", "project:{id}" and
  "dream:{id}".

  Joins are authorized through `AvatarBackend.Authz`, which (in production) reads
  the backing Firestore document with the user's ID token so Firestore Security
  Rules decide access. Unauthorized joins are rejected.

  After a successful join, domain events broadcast to the same topic via
  `AvatarBackend.Events.broadcast/3` are auto-forwarded to the client.
  """
  use Phoenix.Channel

  alias AvatarBackend.Authz

  @impl true
  def join(topic, _params, socket) do
    with {:ok, kind, id} <- parse_topic(topic),
         true <- Authz.can_join?(kind, id, socket.assigns) do
      {:ok, assign(socket, resource_kind: kind, resource_id: id)}
    else
      _ -> {:error, %{reason: "unauthorized"}}
    end
  end

  defp parse_topic(topic) do
    case String.split(topic, ":", parts: 2) do
      ["generation", id] when id != "" -> {:ok, :generation, id}
      ["project", id] when id != "" -> {:ok, :project, id}
      ["dream", id] when id != "" -> {:ok, :dream, id}
      _ -> :error
    end
  end
end
