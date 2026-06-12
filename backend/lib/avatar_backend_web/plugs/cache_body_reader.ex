defmodule AvatarBackendWeb.Plugs.CacheBodyReader do
  @moduledoc """
  Accumulates the raw request body so webhook handlers can verify signatures
  after `Plug.Parsers` has already consumed the stream.
  """

  def read_body(conn, opts) do
    case Plug.Conn.read_body(conn, opts) do
      {:ok, body, conn} ->
        conn =
          update_in(conn.assigns[:raw_body], fn
            nil -> body
            existing -> existing <> body
          end)

        {:ok, body, conn}

      other ->
        other
    end
  end
end
