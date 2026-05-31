defmodule AvatarBackendWeb.Plugs.FirebaseAuth do
  @moduledoc """
  Verifies the Firebase ID token from the Authorization header and assigns the
  Firebase UID (`:firebase_uid`) and the bare token (`:id_token`) onto the conn.
  Rejects unauthorized requests with 401. Firebase remains the source of truth.
  """
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    token = conn |> get_req_header("authorization") |> List.first() |> extract_bearer()

    case AvatarBackend.FirebaseAuth.verify_token(token) do
      {:ok, %{"sub" => uid}} when is_binary(uid) ->
        conn
        |> assign(:firebase_uid, uid)
        |> assign(:id_token, token)

      _ ->
        conn
        |> put_resp_content_type("application/json")
        |> send_resp(401, Jason.encode!(%{"error" => "Unauthorized"}))
        |> halt()
    end
  end

  defp extract_bearer(nil), do: nil

  defp extract_bearer(header) when is_binary(header) do
    case String.trim(header) do
      "Bearer " <> token -> String.trim(token)
      "bearer " <> token -> String.trim(token)
      _ -> nil
    end
  end
end
