defmodule AvatarBackend.IdempotencyTest do
  use ExUnit.Case, async: false

  test "reserves a key once per user" do
    assert {:ok, :new} = AvatarBackend.Idempotency.begin("user-a", "req-1")
    assert {:error, :in_flight} = AvatarBackend.Idempotency.begin("user-a", "req-1")
    assert {:ok, :new} = AvatarBackend.Idempotency.begin("user-b", "req-1")
  end

  test "release allows a retry with the same key" do
    assert {:ok, :new} = AvatarBackend.Idempotency.begin("user-a", "req-2")
    assert :ok = AvatarBackend.Idempotency.release("user-a", "req-2")
    assert {:ok, :new} = AvatarBackend.Idempotency.begin("user-a", "req-2")
  end

  test "complete returns cached response for duplicate keys" do
    response = %{"imageUrl" => "https://example.com/a.png", "creditsRemaining" => 40}

    assert {:ok, :new} = AvatarBackend.Idempotency.begin("user-a", "req-3")
    assert :ok = AvatarBackend.Idempotency.complete("user-a", "req-3", response)
    assert {:ok, {:cached, ^response}} = AvatarBackend.Idempotency.begin("user-a", "req-3")
  end

  test "fingerprints prevent reusing a key with a different request" do
    assert {:ok, :new} = AvatarBackend.Idempotency.begin("user-a", "req-4", "fingerprint-a")

    assert {:error, :key_reused_with_different_request} =
             AvatarBackend.Idempotency.begin("user-a", "req-4", "fingerprint-b")
  end
end
