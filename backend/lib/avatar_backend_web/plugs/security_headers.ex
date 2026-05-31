defmodule AvatarBackendWeb.Plugs.SecurityHeaders do
  @moduledoc "Adds the baseline security response headers to every request."
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    conn
    |> put_resp_header("x-content-type-options", "nosniff")
    |> put_resp_header("x-frame-options", "DENY")
    |> put_resp_header("referrer-policy", "no-referrer")
  end
end
