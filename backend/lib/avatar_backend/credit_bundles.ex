defmodule AvatarBackend.CreditBundles do
  @moduledoc """
  Catalog of purchasable credit top-off bundles.

  Bundles add a fixed number of ledger credits, capped by the user's configured
  credit limit (same rule as refunds).
  """

  @type bundle :: %{
          optional(:id) => String.t(),
          optional(:name) => String.t(),
          optional(:description) => String.t(),
          optional(:credits) => pos_integer(),
          optional(:price_cents) => pos_integer(),
          optional(:currency) => String.t(),
          optional(:stripe_price_id) => String.t()
        }

  @stripe_price_env %{
    "top_off_10k" => "STRIPE_PRICE_TOP_OFF_10K",
    "top_off_50k" => "STRIPE_PRICE_TOP_OFF_50K",
    "top_off_200k" => "STRIPE_PRICE_TOP_OFF_200K"
  }

  @doc "Returns all configured credit bundles."
  @spec list() :: [bundle()]
  def list do
    Application.get_env(:avatar_backend, :credit_bundles, default_bundles())
    |> Enum.map(&normalize_bundle/1)
  end

  @doc "Looks up a bundle by id."
  @spec get(String.t()) :: {:ok, bundle()} | {:error, :bundle_not_found}
  def get(bundle_id) when is_binary(bundle_id) do
    case Enum.find(list(), &(&1.id == bundle_id)) do
      nil -> {:error, :bundle_not_found}
      bundle -> {:ok, bundle}
    end
  end

  @doc "Public API shape for a bundle (camelCase, no internal fields)."
  @spec to_public_map(bundle()) :: map()
  def to_public_map(bundle) do
    %{
      "id" => bundle.id,
      "name" => bundle.name,
      "description" => bundle.description,
      "credits" => bundle.credits,
      "priceCents" => bundle.price_cents,
      "currency" => bundle.currency
    }
  end

  defp default_bundles do
    [
      %{
        id: "top_off_10k",
        name: "10K Credit Top-Off",
        description: "Add 10,000 credits for marketplace bids and forge pulls.",
        credits: 10_000,
        price_cents: 499,
        currency: "usd"
      },
      %{
        id: "top_off_50k",
        name: "50K Credit Top-Off",
        description: "Add 50,000 credits — best value for active traders.",
        credits: 50_000,
        price_cents: 1_999,
        currency: "usd"
      },
      %{
        id: "top_off_200k",
        name: "200K Credit Top-Off",
        description: "Add 200,000 credits for power collectors.",
        credits: 200_000,
        price_cents: 6_999,
        currency: "usd"
      }
    ]
  end

  defp normalize_bundle(bundle) do
    bundle_id = Map.get(bundle, :id) || Map.get(bundle, "id")

    stripe_price_id =
      env_value([
        Map.get(bundle, :stripe_price_id),
        Map.get(bundle, "stripe_price_id"),
        bundle_id && System.get_env(Map.get(@stripe_price_env, bundle_id))
      ])

    case stripe_price_id do
      id when is_binary(id) and id != "" -> Map.put(bundle, :stripe_price_id, id)
      _ -> Map.delete(bundle, :stripe_price_id)
    end
  end

  defp env_value(values) do
    Enum.find_value(values, fn
      value when is_binary(value) and value != "" -> value
      _ -> nil
    end)
  end
end
