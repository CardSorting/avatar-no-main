defmodule AvatarBackendWeb.AuthSession do
  @moduledoc """
  Browser session lifecycle for Firebase Google sign-in.
  """
  import Plug.Conn

  require Logger

  alias AvatarBackend.Credits
  alias AvatarBackend.FirebaseAuth

  @session_max_age_seconds 3_600

  def create(conn, id_token) when is_binary(id_token) do
    case FirebaseAuth.verify_token(id_token) do
      {:ok, %{"sub" => uid, "email" => email} = claims} when is_binary(uid) and is_binary(email) and email != "" ->
        case provision_user(uid) do
          :ok ->
            now = System.system_time(:second)

            conn =
              conn
              |> configure_session(renew: true)
              |> put_session(:firebase_uid, uid)
              |> put_session(:user_email, Map.get(claims, "email"))
              |> put_session(:user_name, Map.get(claims, "name"))
              |> put_session(:authenticated_at, now)
              |> delete_session(:id_token)

            {:ok, conn, %{uid: uid, email: Map.get(claims, "email")}}

          {:error, reason} ->
            Logger.error("Auth session provisioning failed: #{inspect(reason)}")
            {:error, :provision_failed}
        end

      {:error, _reason} ->
        {:error, :invalid_token}
    end
  end

  def delete(conn) do
    conn
    |> configure_session(drop: true)
    |> send_resp(:no_content, "")
  end

  def touch(conn) do
    case get_session(conn, :firebase_uid) do
      uid when is_binary(uid) and uid != "" ->
        put_session(conn, :authenticated_at, System.system_time(:second))

      _ ->
        conn
    end
  end

  def fresh?(session) when is_map(session) do
    case session_age(session) do
      age when is_integer(age) ->
        age <= @session_max_age_seconds

      _ ->
        legacy_session_allowed?(session)
    end
  end

  def session_age(session) when is_map(session) do
    case Map.get(session, "authenticated_at") || Map.get(session, :authenticated_at) do
      at when is_integer(at) -> System.system_time(:second) - at
      _ -> nil
    end
  end

  defp legacy_session_allowed?(session) do
    Application.get_env(:avatar_backend, :allow_legacy_auth_sessions, false) and
      has_uid?(session)
  end

  defp has_uid?(session) do
    case Map.get(session, "firebase_uid") || Map.get(session, :firebase_uid) do
      uid when is_binary(uid) and uid != "" -> true
      _ -> false
    end
  end

  defp provision_user(uid) do
    case Credits.get_user_credits(uid, nil) do
      {:ok, _} -> :ok
      {:error, reason} -> {:error, reason}
    end
  end
end
