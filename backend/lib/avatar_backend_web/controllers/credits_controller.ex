defmodule AvatarBackendWeb.CreditsController do
  use Phoenix.Controller, formats: [:json]
  import Plug.Conn

  alias AvatarBackend.{CreditBundles, CreditPurchases, Payments.Stripe}

  @doc "GET /api/credits/bundles — public catalog of credit top-off bundles."
  def bundles(conn, _params) do
    bundles = CreditBundles.list() |> Enum.map(&CreditBundles.to_public_map/1)

    json(conn, %{
      "bundles" => bundles,
      "checkoutAvailable" => Stripe.configured?()
    })
  end

  @doc "POST /api/credits/checkout — create a Stripe Checkout session for a bundle."
  def checkout(conn, params) do
    uid = conn.assigns.user_id
    bundle_id = params["bundleId"] || params["bundle_id"]

    opts = [
      success_url: params["successUrl"] || params["success_url"],
      cancel_url: params["cancelUrl"] || params["cancel_url"]
    ]
    |> Enum.reject(fn {_key, value} -> is_nil(value) or value == "" end)

    case CreditPurchases.create_checkout(uid, bundle_id, opts) do
      {:ok, session} ->
        json(conn, session)

      {:error, :bundle_not_found} ->
        error(conn, 404, "Bundle not found")

      {:error, :payments_unavailable} ->
        error(conn, 503, "Credit purchases are not configured")

      {:error, :checkout_failed} ->
        error(conn, 502, "Could not start checkout")

      {:error, _} ->
        error(conn, 400, "Invalid checkout request")
    end
  end

  @doc "POST /api/internal/credits/stripe — Stripe webhook for fulfilled purchases."
  def stripe_webhook(conn, _params) do
    body = conn.assigns[:raw_body] || ""
    signature = conn |> get_req_header("stripe-signature") |> List.first()

    case Stripe.handle_webhook(body, signature) do
      {:ok, %{ignored: _type}} ->
        json(conn, %{"ok" => true, "ignored" => true})

      {:ok, result} ->
        json(conn, %{
          "ok" => true,
          "creditsAdded" => result.credits_added,
          "creditsRemaining" => result.credits_remaining,
          "creditsLimit" => result.credits_limit,
          "bundle" => result.bundle
        })

      {:error, :invalid_signature} ->
        error(conn, 400, "Invalid Stripe signature")

      {:error, :payments_unavailable} ->
        error(conn, 503, "Stripe webhook is not configured")

      {:error, :invalid_session} ->
        error(conn, 400, "Invalid checkout session")

      {:error, :payment_not_completed} ->
        error(conn, 400, "Payment not completed")

      {:error, :invalid_payload} ->
        error(conn, 400, "Invalid webhook payload")

      {:error, :credit_limit_reached} ->
        error(conn, 409, "Credit limit reached")

      {:error, _} ->
        error(conn, 400, "Could not fulfill purchase")
    end
  end

  defp error(conn, status, message) do
    conn |> put_status(status) |> json(%{"error" => message})
  end
end
