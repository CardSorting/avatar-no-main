defmodule AvatarBackendWeb.AvatarController do
  @moduledoc """
  Thin HTTP layer over `AvatarBackend.Avatar`. Authentication, App Check, CORS,
  security headers and content-type validation are handled by plugs; this
  controller just extracts the idempotency/request headers and delegates.
  """
  use Phoenix.Controller, formats: [:json]
  import Plug.Conn

  def create(conn, params) do
    uid = conn.assigns.firebase_uid
    token = conn.assigns.id_token

    idempotency_key =
      conn |> get_req_header("idempotency-key") |> List.first() |> normalize_idempotency_key()

    request_id = conn |> get_req_header("x-request-id") |> List.first() |> request_id()

    {status, body} = AvatarBackend.Avatar.generate(uid, token, params, idempotency_key, request_id)

    conn |> put_status(status) |> json(body)
  end

  defp normalize_idempotency_key(key) when is_binary(key) do
    case String.trim(key) do
      "" -> nil
      trimmed -> trimmed
    end
  end

  defp normalize_idempotency_key(_key), do: nil

  defp request_id(id) when is_binary(id) do
    case String.trim(id) do
      "" -> random_request_id()
      trimmed -> String.slice(trimmed, 0, 128)
    end
  end

  defp request_id(_id), do: random_request_id()

  defp random_request_id, do: Base.encode16(:crypto.strong_rand_bytes(8), case: :lower)
end
