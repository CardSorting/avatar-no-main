defmodule AvatarBackend.Batches.LimitsTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Batches.Limits

  test "for_subscription_tier applies studio overrides from billing plans" do
    limits = Limits.for_subscription_tier("studio")

    assert limits.subscription_tier == "studio"
    assert limits.max_jobs_per_batch == 150
    assert limits.max_collection_tiers == 12
    assert limits.max_edits_per_tier == 75
  end

  test "for_subscription_tier applies creator overrides from billing plans" do
    limits = Limits.for_subscription_tier("creator")

    assert limits.max_collection_tiers == 10
    assert limits.max_edits_per_tier == 60
  end

  test "for_subscription_tier keeps free defaults without overrides" do
    limits = Limits.for_subscription_tier("free")

    assert limits.subscription_tier == "free"
    assert limits.max_jobs_per_batch == AvatarBackend.Batches.max_jobs_per_batch()
    assert limits.max_collection_tiers == 8
    assert limits.max_edits_per_tier == 50
  end

  test "expand_opts maps limits into programmatic expansion keywords" do
    limits = Limits.for_subscription_tier("studio")

    assert Limits.expand_opts(limits) == [
             max_jobs: 150,
             max_prompt_chars: limits.max_prompt_chars,
             max_collection_tiers: 12,
             max_edits_per_tier: 75
           ]
  end
end
