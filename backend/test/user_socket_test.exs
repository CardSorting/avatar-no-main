defmodule AvatarBackendWeb.UserSocketTest do
  use AvatarBackendWeb.ChannelCase, async: true

  alias AvatarBackendWeb.UserSocket

  test "connects with a valid Firebase token and assigns the uid" do
    assert {:ok, socket} = connect(UserSocket, %{"token" => "valid:user-123"})
    assert socket.assigns.firebase_uid == "user-123"
    assert socket.assigns.id_token == "valid:user-123"
  end

  test "rejects an invalid token" do
    assert :error = connect(UserSocket, %{"token" => "not-a-real-token"})
  end

  test "rejects a missing token" do
    assert :error = connect(UserSocket, %{})
  end

  test "scopes the socket id per user for targeted disconnects" do
    {:ok, socket} = connect(UserSocket, %{"token" => "valid:user-123"})
    assert UserSocket.id(socket) == "user_socket:user-123"
  end
end
