defmodule AvatarBackendWeb.AuthController do
  use Phoenix.Controller, formats: [:json]

  alias AvatarBackend.FirebaseAuth

  def create(conn, %{"idToken" => token}) when is_binary(token) do
    case FirebaseAuth.verify_token(token) do
      {:ok, %{"sub" => uid} = claims} when is_binary(uid) ->
        conn
        |> configure_session(renew: true)
        |> put_session(:firebase_uid, uid)
        |> put_session(:id_token, String.trim(token))
        |> put_session(:user_email, Map.get(claims, "email"))
        |> json(%{"ok" => true, "uid" => uid})

      _ ->
        conn
        |> put_status(:unauthorized)
        |> json(%{"error" => "Invalid or expired sign-in token"})
    end
  end

  def create(conn, _params) do
    conn
    |> put_status(:bad_request)
    |> json(%{"error" => "Missing idToken"})
  end

  def delete(conn, _params) do
    conn
    |> configure_session(drop: true)
    |> send_resp(:no_content, "")
  end
end
