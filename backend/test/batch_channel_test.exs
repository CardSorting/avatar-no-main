defmodule AvatarBackendWeb.BatchChannelTest do
  use AvatarBackendWeb.ChannelCase, async: false

  alias AvatarBackend.{Batches, Events}
  alias AvatarBackendWeb.UserSocket

  setup do
    uid = "owner-#{System.unique_integer([:positive])}"
    {:ok, socket} = connect(UserSocket, %{"token" => "valid:#{uid}"})
    {:ok, batch} = Batches.create_batch(uid, [%{"prompt" => "a"}])
    %{socket: socket, uid: uid, batch: batch}
  end

  test "owner can join their batch topic", %{socket: socket, batch: batch} do
    assert {:ok, _reply, _socket} = subscribe_and_join(socket, "batch:#{batch.id}", %{})
  end

  test "rejects joining a batch the user does not own", %{socket: socket} do
    {:ok, other} = Batches.create_batch("someone-else", [%{"prompt" => "a"}])
    assert {:error, %{reason: "unauthorized"}} = subscribe_and_join(socket, "batch:#{other.id}", %{})
  end

  test "forwards batch events to the joined client", %{socket: socket, batch: batch} do
    {:ok, _reply, _socket} = subscribe_and_join(socket, "batch:#{batch.id}", %{})

    Events.broadcast(Events.batch_topic(batch.id), "batch_progress", %{"completedJobs" => 1})
    assert_push "batch_progress", %{"completedJobs" => 1}
  end
end
