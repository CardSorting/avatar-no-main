defmodule AvatarBackend.Batches.Limits do
  @moduledoc """
  Resolves batch orchestration quotas from env defaults and subscription tier overrides.
  """

  @max_prompt_chars 4_000

  def base_limits do
    cfg = Application.get_env(:avatar_backend, AvatarBackend.Batches, [])

    %{
      max_jobs_per_batch: cfg[:max_jobs_per_batch] || 100,
      max_collection_tiers: cfg[:max_collection_tiers] || 8,
      max_edits_per_tier: cfg[:max_edits_per_tier] || 50,
      max_prompt_chars: @max_prompt_chars,
      max_global_concurrency: cfg[:max_global_concurrency] || 100,
      max_per_user_concurrency: cfg[:max_per_user_concurrency] || 5
    }
  end

  @doc """
  Returns effective limits for a user, merging tier overrides from Firestore subscription data.
  """
  def for_user(uid, token \\ nil) when is_binary(uid) do
    case AvatarBackend.Firestore.get_user_credits(uid, token) do
      {:ok, %{tier: tier, batch_limits: batch_limits}} when is_map(batch_limits) ->
        base_limits()
        |> Map.merge(batch_limits)
        |> Map.put(:subscription_tier, tier || "free")

      {:ok, %{tier: tier}} when is_binary(tier) and tier != "" ->
        for_subscription_tier(tier)

      _ ->
        for_subscription_tier("free")
    end
  end

  @doc """
  Returns effective limits for a known subscription tier (free, creator, studio, ...).
  """
  def for_subscription_tier(tier) when is_binary(tier) do
    tier = if tier in [nil, ""], do: "free", else: tier

    base_limits()
    |> apply_tier_overrides(tier)
    |> Map.put(:subscription_tier, tier)
  end

  def expand_opts(limits) when is_map(limits) do
    [
      max_jobs: limits.max_jobs_per_batch,
      max_prompt_chars: limits.max_prompt_chars,
      max_collection_tiers: limits.max_collection_tiers,
      max_edits_per_tier: limits.max_edits_per_tier
    ]
  end

  defp apply_tier_overrides(base, tier) do
    cfg = Application.get_env(:avatar_backend, AvatarBackend.Batches, [])
    config_overrides = cfg[:tier_batch_limits] || %{}

    overrides =
      config_overrides
      |> Map.get(tier)
      |> case do
        nil -> AvatarBackend.Billing.batch_limits_for_tier(tier)
        tier_limits -> tier_limits
      end

    case overrides do
      nil -> base
      tier_limits when is_map(tier_limits) -> Map.merge(base, tier_limits)
    end
  end
end
