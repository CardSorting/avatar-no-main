defmodule AvatarBackendWeb.UserChannelTest do
  use AvatarBackendWeb.ChannelCase, async: true

  alias AvatarBackend.Events
  alias AvatarBackendWeb.UserSocket

  setup do
    {:ok, socket} = connect(UserSocket, %{"token" => "valid:user-123"})
    %{socket: socket}
  end

  test "joins its own user topic", %{socket: socket} do
    assert {:ok, _reply, _socket} = subscribe_and_join(socket, "user:user-123", %{})
  end

  test "rejects joining another user's topic", %{socket: socket} do
    assert {:error, %{reason: "unauthorized"}} = subscribe_and_join(socket, "user:someone-else", %{})
  end

  test "forwards broadcast domain events to the client", %{socket: socket} do
    {:ok, _reply, _socket} = subscribe_and_join(socket, "user:user-123", %{})

    Events.broadcast("user:user-123", "generation_completed", %{
      "generationId" => "abc",
      "imageUrl" => "https://example.com/a.png"
    })

    assert_push "generation_completed", %{"generationId" => "abc", "imageUrl" => "https://example.com/a.png"}
  end
end
