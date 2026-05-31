defmodule AvatarBackendWeb.Plugs.JsonContentType do
  @moduledoc "Rejects requests whose Content-Type is not application/json with 415."
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    case get_req_header(conn, "content-type") do
      [content_type | _] ->
        if json?(content_type), do: conn, else: reject(conn)

      [] ->
        reject(conn)
    end
  end

  defp json?(content_type) do
    content_type
    |> String.split(";", parts: 2)
    |> List.first()
    |> String.downcase()
    |> String.trim()
    |> Kernel.==("application/json")
  end

  defp reject(conn) do
    conn
    |> put_resp_content_type("application/json")
    |> send_resp(415, Jason.encode!(%{"error" => "Content-Type must be application/json"}))
    |> halt()
  end
end
