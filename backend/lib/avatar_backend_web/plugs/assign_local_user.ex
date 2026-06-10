defmodule AvatarBackendWeb.Plugs.AssignLocalUser do
  @moduledoc """
  Assigns the configured single local user id onto the conn. No authentication.
  """
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    user_id = Application.get_env(:avatar_backend, :user_id, "local")
    assign(conn, :user_id, user_id)
  end
end
