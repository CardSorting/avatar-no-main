defmodule AvatarBackendWeb.Plugs.Cors do
  @moduledoc """
  Single-origin CORS, delegating the allow/deny decision to `AvatarBackend.Cors`.

  - Handles OPTIONS preflight (204 when allowed, 403 otherwise).
  - Rejects disallowed cross-origin POSTs with 403.
  - Adds the access-control response headers otherwise.
  - Skips the Stripe webhook path entirely (server-to-server, no browser origin).
  """
  import Plug.Conn

  @allow_methods "GET,POST,OPTIONS"
  @allow_headers "authorization,content-type,idempotency-key,x-request-id,x-firebase-appcheck,stripe-signature"

  def init(opts), do: opts

  def call(%Plug.Conn{request_path: "/api/billing/webhook"} = conn, _opts), do: conn

  def call(conn, _opts) do
    headers = origin_headers(conn)

    cond do
      conn.method == "OPTIONS" ->
        if AvatarBackend.Cors.allowed?("OPTIONS", headers, conn.request_path) do
          conn |> put_cors_headers(headers) |> send_resp(204, "") |> halt()
        else
          deny(conn)
        end

      conn.method == "POST" ->
        if AvatarBackend.Cors.allowed?("POST", headers, conn.request_path) do
          put_cors_headers(conn, headers)
        else
          deny(conn)
        end

      true ->
        put_cors_headers(conn, headers)
    end
  end

  defp deny(conn) do
    conn
    |> put_resp_content_type("application/json")
    |> send_resp(403, Jason.encode!(%{"error" => "Origin not allowed"}))
    |> halt()
  end

  defp put_cors_headers(conn, headers) do
    conn
    |> put_resp_header("access-control-allow-origin", AvatarBackend.Cors.response_origin(headers))
    |> put_resp_header("access-control-allow-methods", @allow_methods)
    |> put_resp_header("access-control-allow-headers", @allow_headers)
    |> put_resp_header("vary", "origin")
  end

  defp origin_headers(conn) do
    case get_req_header(conn, "origin") do
      [origin | _] -> %{"origin" => origin}
      [] -> %{}
    end
  end
end
