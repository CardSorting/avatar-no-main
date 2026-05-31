defmodule AvatarBackend.EventsTest do
  use ExUnit.Case, async: true

  alias AvatarBackend.Events

  test "subscribers receive a Phoenix.Socket.Broadcast for the topic" do
    Events.subscribe("generation:events-test-1")
    Events.broadcast("generation:events-test-1", "generation_progress", %{"pct" => 50})

    assert_receive %Phoenix.Socket.Broadcast{
      topic: "generation:events-test-1",
      event: "generation_progress",
      payload: %{"pct" => 50}
    }
  end

  test "unsubscribe stops delivery" do
    Events.subscribe("generation:events-test-2")
    Events.unsubscribe("generation:events-test-2")
    Events.broadcast("generation:events-test-2", "generation_started", %{})

    refute_receive %Phoenix.Socket.Broadcast{topic: "generation:events-test-2"}, 100
  end

  test "topic helpers follow the naming strategy" do
    assert Events.user_topic("u1") == "user:u1"
    assert Events.generation_topic("g1") == "generation:g1"
    assert Events.project_topic("p1") == "project:p1"
    assert Events.dream_topic("d1") == "dream:d1"
  end
end
