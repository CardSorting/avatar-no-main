defmodule AvatarBackendWeb.Plugs.FetchSessionUser do
  @moduledoc """
  Assigns the authenticated Firebase user from the Phoenix session onto the conn.
  Drops expired sessions so stale cookies do not appear signed in.
  """
  import Plug.Conn

  alias AvatarBackendWeb.AuthSession

  def init(opts), do: opts

  def call(conn, _opts) do
    uid = get_session(conn, :firebase_uid)
    email = get_session(conn, :user_email)

    if is_binary(uid) and uid != "" and not session_fresh?(conn) do
      conn
      |> configure_session(drop: true)
      |> assign(:user_id, nil)
      |> assign(:firebase_uid, nil)
      |> assign(:user_email, nil)
    else
      conn
      |> assign(:user_id, uid)
      |> assign(:firebase_uid, uid)
      |> assign(:user_email, email)
      |> maybe_refresh_session(uid)
    end
  end

  defp maybe_refresh_session(conn, uid) when is_binary(uid) and uid != "" do
    AuthSession.touch(conn)
  end

  defp maybe_refresh_session(conn, _), do: conn

  defp session_fresh?(conn) do
    AuthSession.fresh?(%{
      authenticated_at: get_session(conn, :authenticated_at)
    })
  end
end
