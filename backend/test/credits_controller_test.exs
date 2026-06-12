defmodule AvatarBackendWeb.CreditsControllerTest do
  use AvatarBackendWeb.ConnCase, async: false

  alias AvatarBackend.Ledger

  setup do
    Ledger.reset()
    :ok
  end

  test "lists credit bundles without auth", %{conn: conn} do
    conn = get(conn, "/api/credits/bundles")
    body = json_response(conn, 200)

    assert length(body["bundles"]) >= 3
    assert Enum.any?(body["bundles"], &(&1["id"] == "top_off_10k"))
    assert hd(body["bundles"])["priceCents"] > 0
  end

  test "checkout requires auth", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> post("/api/credits/checkout", Jason.encode!(%{"bundleId" => "top_off_10k"}))

    assert json_response(conn, 401)["error"] == "Unauthorized"
  end

  test "checkout returns 503 when Stripe is not configured", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> auth_conn("checkout-user")
      |> post("/api/credits/checkout", Jason.encode!(%{"bundleId" => "top_off_10k"}))

    assert json_response(conn, 503)["error"] =~ "not configured"
  end

  test "checkout returns 404 for unknown bundle", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> auth_conn("checkout-user")
      |> post("/api/credits/checkout", Jason.encode!(%{"bundleId" => "missing"}))

    assert json_response(conn, 404)["error"] == "Bundle not found"
  end

  test "stripe webhook fulfills a completed checkout session", %{conn: conn} do
    uid = "webhook-user"
    purchase_id = "cs_test_#{System.unique_integer([:positive])}"
    secret = "whsec_controller_test"

    original_secret = Application.get_env(:avatar_backend, :stripe_webhook_secret)
    original_limit = Application.get_env(:avatar_backend, :credits_limit)

    on_exit(fn ->
      restore_env(:stripe_webhook_secret, original_secret)
      restore_env(:credits_limit, original_limit)
    end)

    Application.put_env(:avatar_backend, :stripe_webhook_secret, secret)
    Application.put_env(:avatar_backend, :credits_limit, 100_000)

    payload =
      Jason.encode!(%{
        "type" => "checkout.session.completed",
        "data" => %{
          "object" => %{
            "id" => purchase_id,
            "payment_status" => "paid",
            "client_reference_id" => uid,
            "metadata" => %{"uid" => uid, "bundle_id" => "top_off_10k"}
          }
        }
      })

    signature = sign_payload(payload, secret)

    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> put_req_header("stripe-signature", signature)
      |> post("/api/internal/credits/stripe", payload)

    body = json_response(conn, 200)
    assert body["ok"] == true
    assert body["creditsAdded"] == 10_000
    assert body["creditsRemaining"] == 11_000
  end

  defp restore_env(key, value) do
    if value == nil do
      Application.delete_env(:avatar_backend, key)
    else
      Application.put_env(:avatar_backend, key, value)
    end
  end

  defp sign_payload(payload, secret) do
    timestamp = System.system_time(:second)

    signature =
      :crypto.mac(:hmac, :sha256, secret, "#{timestamp}.#{payload}")
      |> Base.encode16(case: :lower)

    "t=#{timestamp},v1=#{signature}"
  end
end
