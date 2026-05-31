defmodule AvatarBackendWeb.BillingController do
  @moduledoc """
  Stripe Checkout creation and webhook fulfillment. The webhook verifies the
  signature against the raw body cached by `AvatarBackendWeb.CacheBodyReader`.
  """
  use Phoenix.Controller, formats: [:json]
  import Plug.Conn
  require Logger

  def checkout(conn, params) do
    uid = conn.assigns.firebase_uid
    success_url = params["successUrl"] || default_success_url()
    cancel_url = params["cancelUrl"] || default_cancel_url()

    case AvatarBackend.Billing.create_checkout(uid, params, success_url, cancel_url) do
      {:ok, %{url: url, id: session_id}} ->
        json(conn, %{"checkoutUrl" => url, "sessionId" => session_id})

      {:error, :stripe_not_configured} ->
        error(conn, 503, "Billing is not configured")

      {:error, :invalid_checkout_request} ->
        error(conn, 400, "Invalid checkout request")

      {:error, :invalid_tier} ->
        error(conn, 400, "Unsupported subscription tier")

      {:error, :stripe_price_not_configured} ->
        error(conn, 503, "Stripe price is not configured for this plan")

      {:error, reason} ->
        Logger.error("Billing checkout failed for #{uid}: #{inspect(reason)}")
        error(conn, 502, "Unable to start checkout right now")
    end
  end

  def webhook(conn, _params) do
    signature = conn |> get_req_header("stripe-signature") |> List.first()
    raw_body = AvatarBackendWeb.CacheBodyReader.raw_body(conn)

    case AvatarBackend.Billing.handle_webhook(raw_body, signature) do
      :ok ->
        json(conn, %{"received" => true})

      {:error, :invalid_signature} ->
        error(conn, 400, "Invalid Stripe signature")

      {:error, :duplicate_event} ->
        json(conn, %{"received" => true, "duplicate" => true})

      {:error, :fulfillment_failed} ->
        error(conn, 500, "Webhook fulfillment failed")

      {:error, reason} ->
        Logger.error("Stripe webhook failed: #{inspect(reason)}")
        error(conn, 400, "Webhook rejected")
    end
  end

  defp error(conn, status, message) do
    conn |> put_status(status) |> json(%{"error" => message})
  end

  defp default_success_url do
    Application.get_env(:avatar_backend, :billing_success_url) ||
      "#{Application.fetch_env!(:avatar_backend, :frontend_origin)}/billing/success"
  end

  defp default_cancel_url do
    Application.get_env(:avatar_backend, :billing_cancel_url) ||
      "#{Application.fetch_env!(:avatar_backend, :frontend_origin)}/billing/cancel"
  end
end
