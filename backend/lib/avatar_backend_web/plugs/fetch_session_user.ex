defmodule AvatarBackendWeb.Plugs.FetchSessionUser do
  @moduledoc """
  Assigns the authenticated Firebase user from the Phoenix session onto the conn.
  """
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    uid = get_session(conn, :firebase_uid)
    email = get_session(conn, :user_email)

    conn
    |> assign(:user_id, uid)
    |> assign(:firebase_uid, uid)
    |> assign(:user_email, email)
    |> assign(:id_token, get_session(conn, :id_token))
  end
end
