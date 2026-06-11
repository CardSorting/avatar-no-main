defmodule AvatarBackend.Gacha.SrFloorTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Gacha.SrFloor

  setup do
    SrFloor.reset()
    :ok
  end

  test "sr floor guarantee activates at threshold and resets on SR+" do
    uid = "sr-floor-user"

    Enum.each(1..4, fn _ -> SrFloor.record_pull(uid, "r") end)
    refute SrFloor.guarantee_active?(uid)

    SrFloor.record_pull(uid, "r")
    assert SrFloor.guarantee_active?(uid)

    SrFloor.record_pull(uid, "sr")
    refute SrFloor.guarantee_active?(uid)
    assert SrFloor.summary(uid).points == 0
  end
end
