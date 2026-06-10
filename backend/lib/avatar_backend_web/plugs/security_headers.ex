defmodule AvatarBackendWeb.Plugs.SecurityHeaders do
  @moduledoc "Adds the baseline security response headers to every request."
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    conn
    |> put_resp_header("x-content-type-options", "nosniff")
    |> maybe_frame_options()
    |> put_resp_header("referrer-policy", "no-referrer")
  end

  defp maybe_frame_options(conn) do
    if html_request?(conn) do
      put_resp_header(conn, "x-frame-options", "SAMEORIGIN")
    else
      put_resp_header(conn, "x-frame-options", "DENY")
    end
  end

  defp html_request?(conn) do
    case get_req_header(conn, "accept") do
      [accept | _] -> String.contains?(accept, "text/html")
      _ -> false
    end
  end
end
