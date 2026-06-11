defmodule AvatarBackend.Gacha.SparkTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Gacha.Spark

  setup do
    Spark.reset()
    :ok
  end

  test "spark guarantee activates at threshold and resets on SSR+" do
    uid = "spark-user"

    Enum.each(1..4, fn _ -> Spark.record_pull(uid, "r") end)
    refute Spark.guarantee_active?(uid)

    Spark.record_pull(uid, "r")
    assert Spark.guarantee_active?(uid)

    Spark.record_pull(uid, "ssr")
    refute Spark.guarantee_active?(uid)
    assert Spark.summary(uid).points == 0
  end
end
