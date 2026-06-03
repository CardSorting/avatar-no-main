defmodule AvatarBackend.Batches.Webhook do
  @moduledoc """
  Delivers signed HTTPS webhooks when batches reach terminal states or when a
  collection tier fully completes. Delivery is fire-and-forget via `Task.start/1`.
  """

  require Logger

  alias AvatarBackend.Batches.Batch
  alias AvatarBackend.HttpClient

  @doc """
  Queues a webhook POST when the batch has a configured `webhook_url`.

  `payload` should already be the enriched batch JSON map callers broadcast on
  PubSub (for example `Batches.batch_progress_payload/1` or a tier payload).
  """
  def deliver(%Batch{webhook_url: nil}, _event, _payload), do: :ok

  def deliver(%Batch{webhook_url: url} = _batch, event, payload)
      when is_binary(url) and is_binary(event) and is_map(payload) do
    body = build_body(event, payload)
    headers = sign_headers(body)

    Task.start(fn ->
      case send_webhook(url, body, headers) do
        :ok -> :ok
        {:error, reason} -> Logger.warning("Batch webhook delivery failed url=#{url} reason=#{inspect(reason)}")
      end
    end)

    :ok
  end

  @doc false
  def build_body(event, payload) do
    Jason.encode!(%{
      "event" => event,
      "timestamp" => DateTime.utc_now() |> DateTime.to_iso8601(),
      "batch" => payload
    })
  end

  @doc false
  def sign_headers(body) when is_binary(body) do
    timestamp = System.system_time(:second)

    headers = [
      {"content-type", "application/json"},
      {"user-agent", "AvatarBackend-Webhook/1.0"}
    ]

    case webhook_secret() do
      nil ->
        headers

      secret ->
        signature =
          :crypto.mac(:hmac, :sha256, secret, "#{timestamp}.#{body}")
          |> Base.encode16(case: :lower)

        [{"x-avatar-signature", "t=#{timestamp},v1=#{signature}"} | headers]
    end
  end

  defp send_webhook(url, body, headers) do
    sender = Application.get_env(:avatar_backend, :batch_webhook_sender, &default_sender/3)
    sender.(url, body, headers)
  end

  defp default_sender(url, body, headers) do
    case HttpClient.request(:post, url, headers, body, timeout: webhook_timeout_ms()) do
      {:ok, {{_, status, _}, _headers, _body}} when status in 200..299 -> :ok
      other -> {:error, other}
    end
  end

  defp webhook_secret do
    case Application.get_env(:avatar_backend, :batch_webhook_secret) do
      nil ->
        case System.get_env("BATCH_WEBHOOK_SECRET") do
          secret when is_binary(secret) and secret != "" -> secret
          _ -> nil
        end

      "" ->
        nil

      secret ->
        secret
    end
  end

  defp webhook_timeout_ms do
    Application.get_env(:avatar_backend, :batch_webhook_timeout_ms, 10_000)
  end
end
