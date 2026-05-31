defmodule AvatarBackend.Events do
  @moduledoc """
  Thin wrapper over Phoenix.PubSub — the internal realtime event bus.

  `broadcast/3` publishes through the endpoint so that any channel joined to the
  topic auto-forwards the event to its browser client, while server-side
  processes that `subscribe/1` receive a `%Phoenix.Socket.Broadcast{}` struct.

  This keeps business logic decoupled from the web layer: contexts call
  `AvatarBackend.Events.broadcast/3` and never touch the endpoint or channels
  directly.
  """

  @pubsub AvatarBackend.PubSub
  @endpoint AvatarBackendWeb.Endpoint

  @doc "Subscribes the calling process to a topic."
  def subscribe(topic) when is_binary(topic), do: Phoenix.PubSub.subscribe(@pubsub, topic)

  @doc "Unsubscribes the calling process from a topic."
  def unsubscribe(topic) when is_binary(topic), do: Phoenix.PubSub.unsubscribe(@pubsub, topic)

  @doc """
  Broadcasts a domain event to a topic.

  Reaches both joined channel clients (auto-forwarded) and any server-side
  subscriber.
  """
  def broadcast(topic, event, payload) when is_binary(topic) and is_binary(event) do
    @endpoint.broadcast(topic, event, payload)
  end

  # Topic naming strategy: "<kind>:<id>", lowercase, colon-delimited, id last so
  # wildcard channel matchers ("generation:*") work. Keep ids opaque/non-guessable
  # where they grant access.
  def user_topic(uid) when is_binary(uid), do: "user:" <> uid
  def generation_topic(id) when is_binary(id), do: "generation:" <> id
  def project_topic(id) when is_binary(id), do: "project:" <> id
  def dream_topic(id) when is_binary(id), do: "dream:" <> id
  def batch_topic(id) when is_binary(id), do: "batch:" <> id
end
