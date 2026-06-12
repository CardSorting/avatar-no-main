defmodule AvatarBackendWeb.AuthController do
  use Phoenix.Controller, formats: [:json]

  alias AvatarBackendWeb.AuthSession

  def create(conn, %{"idToken" => token}) when is_binary(token) do
    case AuthSession.create(conn, token) do
      {:ok, conn, %{uid: uid}} ->
        json(conn, %{"ok" => true, "uid" => uid})

      {:error, :invalid_token} ->
        conn
        |> put_status(:unauthorized)
        |> json(%{"error" => "Invalid or expired Google sign-in. Please try again."})

      {:error, :provision_failed} ->
        conn
        |> put_status(:service_unavailable)
        |> json(%{"error" => "Your account could not be set up. Please try again in a moment."})
    end
  end

  def create(conn, _params) do
    conn
    |> put_status(:bad_request)
    |> json(%{"error" => "Missing idToken"})
  end

  def delete(conn, _params) do
    AuthSession.delete(conn)
  end
end
