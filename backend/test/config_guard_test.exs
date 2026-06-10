defmodule AvatarBackend.ConfigGuardTest do
  use ExUnit.Case, async: false

  test "validate! passes with file-backed ledger in test configuration" do
    assert :ok = AvatarBackend.ConfigGuard.validate!()
  end
end
