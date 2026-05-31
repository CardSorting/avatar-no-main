defmodule AvatarBackendWeb.UserSocket do
  @moduledoc """
  Realtime socket authenticated with a Firebase ID token.

  The browser passes the token as a connect param; we verify it with the same
  verifier used by the REST layer and store the Firebase UID (and the raw token,
  for Firestore-passthrough authorization) on the socket assigns. No Phoenix
  session or second identity system is introduced.
  """
  use Phoenix.Socket

  channel "user:*", AvatarBackendWeb.UserChannel
  channel "batch:*", AvatarBackendWeb.BatchChannel
  channel "generation:*", AvatarBackendWeb.ResourceChannel
  channel "project:*", AvatarBackendWeb.ResourceChannel
  channel "dream:*", AvatarBackendWeb.ResourceChannel

  @impl true
  def connect(%{"token" => token}, socket, _connect_info) when is_binary(token) do
    case verifier().verify_token(token) do
      {:ok, %{"sub" => uid}} when is_binary(uid) ->
        {:ok, assign(socket, firebase_uid: uid, id_token: token)}

      _ ->
        :error
    end
  end

  def connect(_params, _socket, _connect_info), do: :error

  # Scopes the socket per user so all of a user's connections can be force-
  # disconnected on revocation via `AvatarBackendWeb.Endpoint.broadcast(id, "disconnect", %{})`.
  @impl true
  def id(%{assigns: %{firebase_uid: uid}}), do: "user_socket:" <> uid
  def id(_socket), do: nil

  defp verifier do
    Application.get_env(:avatar_backend, :firebase_token_verifier, AvatarBackend.FirebaseAuth)
  end
end
