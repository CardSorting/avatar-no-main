defmodule AvatarBackendWeb.Plugs.WorkerAuth do
  @moduledoc """
  Authenticates trusted worker callbacks via a shared secret presented as
  `Authorization: Bearer <secret>`. This is caller authentication for internal
  endpoints, not a user-identity system (no Firebase/Guardian here).
  """
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    secret = Application.get_env(:avatar_backend, :worker_callback_secret)
    provided = conn |> get_req_header("authorization") |> List.first() |> extract_bearer()

    cond do
      not is_binary(secret) or secret == "" ->
        deny(conn, 503, "Worker callbacks are not configured")

      is_binary(provided) and Plug.Crypto.secure_compare(provided, secret) ->
        conn

      true ->
        deny(conn, 401, "Unauthorized")
    end
  end

  defp deny(conn, status, message) do
    conn
    |> put_resp_content_type("application/json")
    |> send_resp(status, Jason.encode!(%{"error" => message}))
    |> halt()
  end

  defp extract_bearer(nil), do: nil

  defp extract_bearer(header) when is_binary(header) do
    case String.trim(header) do
      "Bearer " <> token -> String.trim(token)
      "bearer " <> token -> String.trim(token)
      token -> String.trim(token)
    end
  end
end
