defmodule AvatarBackend.Payments.Stripe do
  @moduledoc """
  Minimal Stripe Checkout + webhook helpers (raw HTTPS, no SDK dependency).
  """

  require Logger

  alias AvatarBackend.{CreditBundles, CreditPurchases, HttpClient}

  @checkout_url "https://api.stripe.com/v1/checkout/sessions"

  @doc false
  def configured? do
    secret_key() != nil
  end

  @doc """
  Creates a one-time Checkout Session for a credit bundle.
  """
  def create_checkout_session(uid, bundle, opts \\ []) do
    case secret_key() do
      nil ->
        {:error, :payments_unavailable}

      secret ->
        success_url = Keyword.get(opts, :success_url, checkout_success_url())
        cancel_url = Keyword.get(opts, :cancel_url, checkout_cancel_url())

        body =
          checkout_form(
            [
              {"mode", "payment"},
              {"success_url", success_url},
              {"cancel_url", cancel_url},
              {"client_reference_id", uid},
              {"metadata[uid]", uid},
              {"metadata[bundle_id]", bundle.id}
            ] ++ checkout_line_item_fields(bundle)
          )

        case stripe_request(:post, @checkout_url, secret, body) do
          {:ok, %{"id" => session_id, "url" => url}} ->
            {:ok, %{"checkoutUrl" => url, "sessionId" => session_id}}

          {:ok, %{"error" => error}} ->
            Logger.error("Stripe checkout failed: #{inspect(error)}")
            {:error, :checkout_failed}

          {:error, reason} ->
            Logger.error("Stripe checkout request failed: #{inspect(reason)}")
            {:error, :checkout_failed}
        end
    end
  end

  @doc """
  Verifies a Stripe webhook signature and fulfills completed checkout sessions.
  """
  def handle_webhook(raw_body, signature_header) when is_binary(raw_body) do
    with {:ok, secret} <- webhook_secret(),
         :ok <- verify_signature(raw_body, signature_header, secret),
         {:ok, event} <- Jason.decode(raw_body),
         {:ok, result} <- dispatch_event(event) do
      {:ok, result}
    end
  end

  defp dispatch_event(%{"type" => "checkout.session.completed", "data" => %{"object" => session}}) do
    with uid when is_binary(uid) <- session_uid(session),
         bundle_id when is_binary(bundle_id) <- session_bundle_id(session),
         purchase_id when is_binary(purchase_id) <- session["id"],
         {:ok, _bundle} <- CreditBundles.get(bundle_id),
         true <- session["payment_status"] in ["paid", "no_payment_required"] do
      CreditPurchases.fulfill(uid, bundle_id, purchase_id)
    else
      nil -> {:error, :invalid_session}
      {:error, :bundle_not_found} -> {:error, :invalid_session}
      false -> {:error, :payment_not_completed}
    end
  end

  defp dispatch_event(%{"type" => type}) do
    {:ok, %{ignored: type}}
  end

  defp dispatch_event(_), do: {:error, :invalid_payload}

  defp session_uid(%{"client_reference_id" => uid}) when is_binary(uid) and uid != "", do: uid

  defp session_uid(%{"metadata" => %{"uid" => uid}}) when is_binary(uid) and uid != "", do: uid

  defp session_uid(_), do: nil

  defp session_bundle_id(%{"metadata" => %{"bundle_id" => bundle_id}})
       when is_binary(bundle_id) and bundle_id != "",
       do: bundle_id

  defp session_bundle_id(_), do: nil

  defp verify_signature(payload, signature_header, secret)
       when is_binary(signature_header) and is_binary(secret) do
    with {:ok, timestamp, signatures} <- parse_signature_header(signature_header),
         :ok <- ensure_fresh_timestamp(timestamp),
         expected <- compute_signature(secret, timestamp, payload),
         true <- Enum.any?(signatures, &secure_compare(&1, expected)) do
      :ok
    else
      _ -> {:error, :invalid_signature}
    end
  end

  defp verify_signature(_, _, _), do: {:error, :invalid_signature}

  defp parse_signature_header(header) do
    parts = String.split(header, ",", trim: true)

    timestamp =
      Enum.find_value(parts, fn part ->
        case String.split(part, "=", parts: 2) do
          ["t", value] -> value
          _ -> nil
        end
      end)

    signatures =
      Enum.flat_map(parts, fn part ->
        case String.split(part, "=", parts: 2) do
          ["v1", value] -> [value]
          _ -> []
        end
      end)

    case timestamp do
      ts when is_binary(ts) and ts != "" ->
        if signatures == [] do
          {:error, :invalid_signature}
        else
          {:ok, ts, signatures}
        end

      _ ->
        {:error, :invalid_signature}
    end
  end

  defp ensure_fresh_timestamp(timestamp) do
    tolerance = Application.get_env(:avatar_backend, :stripe_webhook_tolerance_seconds, 300)

    case Integer.parse(timestamp) do
      {unix, ""} ->
        if abs(System.system_time(:second) - unix) <= tolerance do
          :ok
        else
          {:error, :invalid_signature}
        end

      _ ->
        {:error, :invalid_signature}
    end
  end

  defp compute_signature(secret, timestamp, payload) do
    :crypto.mac(:hmac, :sha256, secret, "#{timestamp}.#{payload}")
    |> Base.encode16(case: :lower)
  end

  defp secure_compare(left, right) when is_binary(left) and is_binary(right) do
    byte_size(left) == byte_size(right) and :crypto.hash_equals(left, right)
  end

  defp secure_compare(_, _), do: false

  defp stripe_request(method, url, secret, body) do
    headers = [
      {"authorization", "Bearer #{secret}"},
      {"content-type", "application/x-www-form-urlencoded"}
    ]

    case HttpClient.request(method, url, headers, body, content_type: "application/x-www-form-urlencoded") do
      {:ok, {{_, 200, _}, _headers, response_body}} ->
        Jason.decode(response_body)

      {:ok, {{_, status, _}, _headers, response_body}} when status in 400..499 ->
        case Jason.decode(response_body) do
          {:ok, decoded} -> {:ok, decoded}
          _ -> {:error, {:stripe_error, status}}
        end

      other ->
        {:error, other}
    end
  end

  defp checkout_form(fields) do
    fields
    |> Enum.map(fn {key, value} -> "#{URI.encode_www_form(key)}=#{URI.encode_www_form(value)}" end)
    |> Enum.join("&")
  end

  @doc false
  def checkout_line_item_fields(%{stripe_price_id: price_id}) when is_binary(price_id) and price_id != "" do
    [
      {"line_items[0][quantity]", "1"},
      {"line_items[0][price]", price_id}
    ]
  end

  def checkout_line_item_fields(bundle) do
    [
      {"line_items[0][quantity]", "1"},
      {"line_items[0][price_data][currency]", bundle.currency},
      {"line_items[0][price_data][unit_amount]", Integer.to_string(bundle.price_cents)},
      {"line_items[0][price_data][product_data][name]", bundle.name},
      {"line_items[0][price_data][product_data][description]", bundle.description}
    ]
  end

  defp secret_key do
    env_value([
      Application.get_env(:avatar_backend, :stripe_secret_key),
      System.get_env("STRIPE_SECRET_KEY")
    ])
  end

  defp webhook_secret do
    case env_value([
           Application.get_env(:avatar_backend, :stripe_webhook_secret),
           System.get_env("STRIPE_WEBHOOK_SECRET")
         ]) do
      nil -> {:error, :payments_unavailable}
      secret -> {:ok, secret}
    end
  end

  defp checkout_success_url do
    Application.get_env(:avatar_backend, :stripe_checkout_success_url) ||
      System.get_env("STRIPE_CHECKOUT_SUCCESS_URL") ||
      "http://localhost:4000/forge/credits?credits=purchased"
  end

  defp checkout_cancel_url do
    Application.get_env(:avatar_backend, :stripe_checkout_cancel_url) ||
      System.get_env("STRIPE_CHECKOUT_CANCEL_URL") ||
      "http://localhost:4000/forge/credits?credits=cancelled"
  end

  defp env_value(values) do
    Enum.find_value(values, fn
      value when is_binary(value) and value != "" -> value
      _ -> nil
    end)
  end
end
