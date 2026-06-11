defmodule AvatarBackend.Gacha.PityTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Gacha.Pity

  setup do
    Pity.reset()
    :ok
  end

  test "counters increment and reset on tier hits" do
    uid = "pity-user"

    assert :ok = Pity.record_pull(uid, "r")
    state = Pity.get(uid)
    assert state.pulls_since_ssr == 1
    assert state.pulls_since_ur == 1

    assert :ok = Pity.record_pull(uid, "ssr")
    state = Pity.get(uid)
    assert state.pulls_since_ssr == 0
    assert state.pulls_since_ur == 2

    assert :ok = Pity.record_pull(uid, "ur")
    state = Pity.get(uid)
    assert state.pulls_since_ssr == 0
    assert state.pulls_since_ur == 0
  end

  test "summary exposes progress labels for forge UI" do
    uid = "pity-summary-user"

    Enum.each(1..8, fn _ -> Pity.record_pull(uid, "r") end)
    summary = Pity.summary(uid)

    assert summary.pulls_since_ssr == 8
    assert summary.ssr_progress_percent == 80.0
    assert summary.next_hard_pity =~ "SSR"
  end

  test "sr drought counter activates relief multiplier" do
    uid = "drought-user"

    Enum.each(1..7, fn _ -> Pity.record_pull(uid, "r") end)
    refute Pity.drought_active?(Pity.get(uid))

    assert :ok = Pity.record_pull(uid, "r")
    assert Pity.drought_active?(Pity.get(uid))

    summary = Pity.summary(uid)
    assert summary.drought_active
    assert Pity.weight_multiplier(Pity.get(uid), "sr") > 2.0

    assert :ok = Pity.record_pull(uid, "sr")
    refute Pity.drought_active?(Pity.get(uid))
  end
end
