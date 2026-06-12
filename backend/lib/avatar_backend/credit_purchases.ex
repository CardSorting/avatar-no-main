defmodule AvatarBackend.CreditPurchases do
  @moduledoc """
  Fulfills credit bundle purchases onto the ledger and creates Stripe Checkout
  sessions when payments are configured.
  """

  alias AvatarBackend.{CreditBundles, Credits, Payments.Stripe}

  @doc """
  Credits a user's wallet for a purchased bundle.

  `purchase_id` must be stable and unique per payment (for example a Stripe
  Checkout Session id or PaymentIntent id) so retries are idempotent.
  """
  @spec fulfill(String.t(), String.t(), String.t()) ::
          {:ok, map()} | {:error, atom()}
  def fulfill(uid, bundle_id, purchase_id)
      when is_binary(uid) and is_binary(bundle_id) and is_binary(purchase_id) do
    with {:ok, bundle} <- CreditBundles.get(bundle_id),
         {:ok, result} <- Credits.purchase_credits(uid, bundle.credits, purchase_id, bundle_id: bundle_id) do
      {:ok,
       %{
         credits_added: result.credits_added,
         credits_remaining: result.credits_remaining,
         credits_limit: result.credits_limit,
         bundle: CreditBundles.to_public_map(bundle)
       }}
    end
  end

  @doc """
  Creates a Stripe Checkout session for the given bundle.

  Returns `{:error, :payments_unavailable}` when Stripe is not configured.
  """
  @spec create_checkout(String.t(), String.t(), keyword()) ::
          {:ok, map()} | {:error, atom()}
  def create_checkout(uid, bundle_id, opts \\ []) when is_binary(uid) and is_binary(bundle_id) do
    with {:ok, bundle} <- CreditBundles.get(bundle_id),
         {:ok, session} <- Stripe.create_checkout_session(uid, bundle, opts) do
      {:ok, session}
    end
  end
end
