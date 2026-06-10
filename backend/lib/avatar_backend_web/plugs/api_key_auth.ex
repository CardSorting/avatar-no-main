defmodule AvatarBackendWeb.Plugs.ApiKeyAuth do
  @moduledoc """
  Verifies the shared API key from the Authorization header and assigns the
  configured single-user id (`:user_id`) onto the conn.
  """
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    expected = Application.get_env(:avatar_backend, :api_key)
    token = conn |> get_req_header("authorization") |> List.first() |> extract_bearer()

    if valid_key?(expected, token) do
      user_id = Application.get_env(:avatar_backend, :user_id, "local")
      assign(conn, :user_id, user_id)
    else
      conn
      |> put_resp_content_type("application/json")
      |> send_resp(401, Jason.encode!(%{"error" => "Unauthorized"}))
      |> halt()
    end
  end

  defp valid_key?(expected, token) when is_binary(expected) and expected != "" and is_binary(token) do
    byte_size(expected) == byte_size(token) and Plug.Crypto.secure_compare(expected, token)
  end

  defp valid_key?(_, _), do: false

  defp extract_bearer(nil), do: nil

  defp extract_bearer(header) when is_binary(header) do
    case String.trim(header) do
      "Bearer " <> token -> String.trim(token)
      "bearer " <> token -> String.trim(token)
      _ -> nil
    end
  end
end
