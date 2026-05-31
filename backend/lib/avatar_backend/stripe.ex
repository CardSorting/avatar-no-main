defmodule AvatarBackend.Stripe do
  @moduledoc """
  Minimal Stripe REST client for Checkout Sessions and webhook verification.
  """
  @api_base "https://api.stripe.com/v1"

  def create_checkout_session(params) when is_map(params) do
    with {:ok, secret_key} <- secret_key(),
         body <- encode_form(params),
         headers <- stripe_headers(secret_key) do
      case AvatarBackend.HttpClient.request(:post, "#{@api_base}/checkout/sessions", headers, body,
             content_type: "application/x-www-form-urlencoded"
           ) do
        {:ok, {{_, status, _}, _headers, response_body}} when status in 200..299 ->
          case decode_json(response_body) do
            {:ok, %{"url" => url, "id" => id}} when is_binary(url) ->
              {:ok, %{url: url, id: id}}

            {:ok, _} ->
              {:error, :invalid_stripe_response}

            error ->
              error
          end

        {:ok, {{_, status, _}, _headers, response_body}} ->
          {:error, {:stripe_failed, status, response_body}}

        {:error, reason} ->
          {:error, {:stripe_unavailable, reason}}
      end
    end
  end

  def verify_webhook_signature(raw_body, signature_header, tolerance_seconds \\ 300) do
    with {:ok, secret} <- webhook_secret(),
         {:ok, timestamp, signatures} <- parse_signature_header(signature_header),
         :ok <- verify_timestamp(timestamp, tolerance_seconds),
         expected <- compute_signature(secret, timestamp, raw_body),
         true <- Enum.any?(signatures, fn sig -> secure_compare(expected, sig) end) do
      :ok
    else
      false -> {:error, :invalid_signature}
      error -> error
    end
  end

  defp verify_timestamp(timestamp, tolerance_seconds) do
    now = System.system_time(:second)

    if abs(now - timestamp) <= tolerance_seconds do
      :ok
    else
      {:error, :stale_webhook_timestamp}
    end
  end

  defp parse_signature_header(header) when is_binary(header) do
    parts =
      header
      |> String.split(",")
      |> Enum.map(&String.trim/1)

    timestamp =
      parts
      |> Enum.find_value(fn part ->
        case String.split(part, "=", parts: 2) do
          ["t", value] -> String.to_integer(value)
          _ -> nil
        end
      end)

    signatures =
      parts
      |> Enum.flat_map(fn part ->
        case String.split(part, "=", parts: 2) do
          ["v1", value] -> [value]
          _ -> []
        end
      end)

    if is_integer(timestamp) and signatures != [] do
      {:ok, timestamp, signatures}
    else
      {:error, :invalid_signature_header}
    end
  rescue
    _ -> {:error, :invalid_signature_header}
  end

  defp compute_signature(secret, timestamp, raw_body) do
    message = "#{timestamp}.#{raw_body}"
    :crypto.mac(:hmac, :sha256, secret, message) |> Base.encode16(case: :lower)
  end

  defp secure_compare(left, right) when is_binary(left) and is_binary(right) do
    byte_size(left) == byte_size(right) and :crypto.hash_equals(left, right)
  end

  defp secure_compare(_, _), do: false

  defp stripe_headers(secret_key) do
    [
      {"authorization", "Bearer #{secret_key}"},
      {"content-type", "application/x-www-form-urlencoded"}
    ]
  end

  defp encode_form(params) do
    params
    |> flatten_params()
    |> URI.encode_query()
  end

  defp flatten_params(params, prefix \\ nil) do
    Enum.flat_map(params, fn
      {key, value} when is_map(value) ->
        nested_prefix = if prefix, do: "#{prefix}[#{key}]", else: to_string(key)
        flatten_params(value, nested_prefix)

      {key, value} when is_list(value) ->
        value
        |> Enum.with_index()
        |> Enum.flat_map(fn {item, index} ->
          item_prefix = if prefix, do: "#{prefix}[#{key}][#{index}]", else: "#{key}[#{index}]"

          if is_map(item) do
            flatten_params(item, item_prefix)
          else
            [{item_prefix, item}]
          end
        end)

      {key, value} ->
        full_key = if prefix, do: "#{prefix}[#{key}]", else: to_string(key)
        [{full_key, value}]
    end)
  end

  defp secret_key do
    case Application.get_env(:avatar_backend, :stripe_secret_key) do
      value when is_binary(value) and value != "" -> {:ok, value}
      _ -> {:error, :stripe_not_configured}
    end
  end

  defp webhook_secret do
    case Application.get_env(:avatar_backend, :stripe_webhook_secret) do
      value when is_binary(value) and value != "" -> {:ok, value}
      _ -> {:error, :stripe_webhook_not_configured}
    end
  end

  defp decode_json(body) do
    {:ok, :json.decode(body)}
  rescue
    _ -> {:error, :bad_json}
  end
end
