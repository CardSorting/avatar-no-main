defmodule AvatarBackendWeb.ResourceChannelTest do
  use AvatarBackendWeb.ChannelCase, async: true

  alias AvatarBackend.Events
  alias AvatarBackendWeb.UserSocket

  setup do
    {:ok, socket} = connect(UserSocket, %{"token" => "valid:user-1"})
    %{socket: socket}
  end

  test "joins an authorized generation topic", %{socket: socket} do
    assert {:ok, _reply, _socket} = subscribe_and_join(socket, "generation:allow-123", %{})
  end

  test "rejects an unauthorized generation topic", %{socket: socket} do
    assert {:error, %{reason: "unauthorized"}} =
             subscribe_and_join(socket, "generation:deny-123", %{})
  end

  test "authorizes project and dream topics through the same gate", %{socket: socket} do
    assert {:ok, _reply, _socket} = subscribe_and_join(socket, "project:allow-9", %{})
    assert {:ok, _reply, _socket} = subscribe_and_join(socket, "dream:allow-9", %{})
    assert {:error, %{reason: "unauthorized"}} = subscribe_and_join(socket, "project:nope", %{})
  end

  test "delivers generation events after an authorized join", %{socket: socket} do
    {:ok, _reply, _socket} = subscribe_and_join(socket, "generation:allow-123", %{})

    Events.broadcast("generation:allow-123", "generation_progress", %{"pct" => 42})

    assert_push "generation_progress", %{"pct" => 42}
  end
end
