defmodule AvatarBackend.CreditBundlesTest do
  use ExUnit.Case, async: true

  alias AvatarBackend.CreditBundles

  test "lists configured credit top-off bundles" do
    bundles = CreditBundles.list()

    assert length(bundles) >= 3
    assert Enum.any?(bundles, &(&1.id == "top_off_10k"))
    assert Enum.all?(bundles, &(is_integer(&1.credits) and &1.credits > 0))
  end

  test "returns public bundle maps without internal fields" do
    assert {:ok, bundle} = CreditBundles.get("top_off_50k")

    assert CreditBundles.to_public_map(bundle) == %{
             "id" => "top_off_50k",
             "name" => "50K Credit Top-Off",
             "description" => "Add 50,000 credits — best value for active traders.",
             "credits" => 50_000,
             "priceCents" => 1_999,
             "currency" => "usd"
           }
  end

  test "returns bundle_not_found for unknown ids" do
    assert {:error, :bundle_not_found} = CreditBundles.get("missing")
  end
end

defmodule AvatarBackend.CreditPurchasesTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.{CreditPurchases, Credits, Ledger}
  alias AvatarBackend.Ledger.Accounts

  setup do
    Ledger.reset()

    original_limit = Application.get_env(:avatar_backend, :credits_limit)
    Application.put_env(:avatar_backend, :credits_limit, 100_000)

    on_exit(fn ->
      if original_limit == nil do
        Application.delete_env(:avatar_backend, :credits_limit)
      else
        Application.put_env(:avatar_backend, :credits_limit, original_limit)
      end
    end)

    :ok
  end

  test "fulfills a bundle purchase onto the ledger" do
    uid = "purchase-user-1"
    purchase_id = "cs_test_#{System.unique_integer([:positive])}"

    assert {:ok, %{credits_remaining: 1_000}} = Credits.get_user_credits(uid, nil)

    assert {:ok, result} = CreditPurchases.fulfill(uid, "top_off_10k", purchase_id)

    assert result.credits_added == 10_000
    assert result.credits_remaining == 11_000
    assert result.bundle["id"] == "top_off_10k"
    assert Ledger.balance(Accounts.user(uid)) == 11_000
  end

  test "purchase fulfillment is idempotent by purchase id" do
    uid = "purchase-user-2"
    purchase_id = "cs_test_#{System.unique_integer([:positive])}"

    assert {:ok, first} = CreditPurchases.fulfill(uid, "top_off_10k", purchase_id)
    assert {:ok, second} = CreditPurchases.fulfill(uid, "top_off_10k", purchase_id)

    assert first.credits_added == 10_000
    assert second.credits_added == 0
    assert second.credits_remaining == first.credits_remaining
    assert length(Ledger.list_entries(account: Accounts.user(uid))) == 2
  end

  test "purchase is capped by the configured credit limit" do
    Application.put_env(:avatar_backend, :credits_limit, 1_000)

    uid = "purchase-user-3"
    purchase_id = "cs_test_#{System.unique_integer([:positive])}"

    assert {:ok, _} = Credits.get_user_credits(uid, nil)

    assert {:ok, %{credits_remaining: 900}} =
             Credits.spend_credits(uid, nil, 100, "model", "req-cap-purchase", "create")

    assert {:ok, result} = CreditPurchases.fulfill(uid, "top_off_50k", purchase_id)

    assert result.credits_added == 100
    assert result.credits_remaining == 1_000
  end

  test "rejects purchase when already at credit limit" do
    Application.put_env(:avatar_backend, :credits_limit, 1_000)

    uid = "purchase-user-4"
    purchase_id = "cs_test_#{System.unique_integer([:positive])}"

    assert {:ok, %{credits_remaining: 1_000}} = Credits.get_user_credits(uid, nil)
    assert {:error, :credit_limit_reached} = CreditPurchases.fulfill(uid, "top_off_10k", purchase_id)
  end
end

defmodule AvatarBackend.LedgerCreditsPurchaseTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.{Credits, Ledger}
  alias AvatarBackend.Ledger.Accounts

  setup do
    Ledger.reset()

    original_limit = Application.get_env(:avatar_backend, :credits_limit)
    Application.put_env(:avatar_backend, :credits_limit, 100_000)

    on_exit(fn ->
      if original_limit == nil do
        Application.delete_env(:avatar_backend, :credits_limit)
      else
        Application.put_env(:avatar_backend, :credits_limit, original_limit)
      end
    end)

    :ok
  end

  test "records purchase entries against issuance" do
    uid = "ledger-purchase-user"
    purchase_id = "pi_test_#{System.unique_integer([:positive])}"

    assert {:ok, _} = Credits.get_user_credits(uid, nil)

    assert {:ok, result} =
             Credits.purchase_credits(uid, 250, purchase_id, bundle_id: "top_off_10k")

    assert result.credits_added == 250
    assert result.credits_remaining == 1_250

    [grant, purchase] = Ledger.list_entries(account: Accounts.user(uid))
    assert grant.type == "grant"
    assert purchase.type == "purchase"
    assert purchase.tx_id == "purchase:#{purchase_id}"
  end
end

defmodule AvatarBackend.Payments.StripeCheckoutTest do
  use ExUnit.Case, async: true

  alias AvatarBackend.Payments.Stripe

  test "uses configured Stripe price id when present" do
    bundle = %{
      id: "top_off_10k",
      name: "10K Credit Top-Off",
      description: "test",
      credits: 10_000,
      price_cents: 499,
      currency: "usd",
      stripe_price_id: "price_test_10k"
    }

    fields = Stripe.checkout_line_item_fields(bundle)

    assert {"line_items[0][price]", "price_test_10k"} in fields
    refute Enum.any?(fields, fn {key, _} -> String.starts_with?(key, "line_items[0][price_data]") end)
  end

  test "falls back to inline price data without Stripe price id" do
    bundle = %{
      id: "top_off_10k",
      name: "10K Credit Top-Off",
      description: "test",
      credits: 10_000,
      price_cents: 499,
      currency: "usd"
    }

    fields = Stripe.checkout_line_item_fields(bundle)

    assert {"line_items[0][price_data][unit_amount]", "499"} in fields
    assert {"line_items[0][price_data][product_data][name]", "10K Credit Top-Off"} in fields
  end
end

defmodule AvatarBackend.Payments.StripeTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.{CreditPurchases, Credits, Ledger, Payments.Stripe}
  alias AvatarBackend.Ledger.Accounts

  setup do
    Ledger.reset()
    original_secret = Application.get_env(:avatar_backend, :stripe_webhook_secret)
    original_limit = Application.get_env(:avatar_backend, :credits_limit)

    Application.put_env(:avatar_backend, :stripe_webhook_secret, "whsec_test_secret")
    Application.put_env(:avatar_backend, :credits_limit, 100_000)

    on_exit(fn ->
      restore_env(:stripe_webhook_secret, original_secret)
      restore_env(:credits_limit, original_limit)
    end)

    :ok
  end

  test "fulfills checkout.session.completed webhook events" do
    uid = "stripe-user-1"
    purchase_id = "cs_test_#{System.unique_integer([:positive])}"

    assert {:ok, _} = Credits.get_user_credits(uid, nil)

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

    signature = sign_payload(payload, "whsec_test_secret")

    assert {:ok, result} = Stripe.handle_webhook(payload, signature)
    assert result.credits_added == 10_000
    assert Ledger.balance(Accounts.user(uid)) == 11_000
  end

  test "ignores unrelated webhook event types" do
    payload = Jason.encode!(%{"type" => "payment_intent.succeeded", "data" => %{}})
    signature = sign_payload(payload, "whsec_test_secret")

    assert {:ok, %{ignored: "payment_intent.succeeded"}} = Stripe.handle_webhook(payload, signature)
  end

  test "rejects invalid webhook signatures" do
    payload = Jason.encode!(%{"type" => "checkout.session.completed", "data" => %{}})

    assert {:error, :invalid_signature} = Stripe.handle_webhook(payload, "t=1,v1=bad")
  end

  defp sign_payload(payload, secret) do
    timestamp = System.system_time(:second)

    signature =
      :crypto.mac(:hmac, :sha256, secret, "#{timestamp}.#{payload}")
      |> Base.encode16(case: :lower)

    "t=#{timestamp},v1=#{signature}"
  end

  defp restore_env(key, value) do
    if value == nil do
      Application.delete_env(:avatar_backend, key)
    else
      Application.put_env(:avatar_backend, key, value)
    end
  end
end
