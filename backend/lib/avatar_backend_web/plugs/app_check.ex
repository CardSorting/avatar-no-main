defmodule AvatarBackendWeb.Plugs.AppCheck do
  @moduledoc "Verifies the Firebase App Check token header for protected routes."
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    token = conn |> get_req_header("x-firebase-appcheck") |> List.first()

    case AvatarBackend.FirebaseAppCheck.verify_header(token) do
      :ok ->
        conn

      {:error, :missing_app_check_token} ->
        reject(conn, 403, "App Check token required")

      {:error, :app_check_unavailable} ->
        reject(conn, 503, "App Check verification unavailable")

      {:error, _} ->
        reject(conn, 403, "Invalid App Check token")
    end
  end

  defp reject(conn, status, message) do
    conn
    |> put_resp_content_type("application/json")
    |> send_resp(status, Jason.encode!(%{"error" => message}))
    |> halt()
  end
end
