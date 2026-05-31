defmodule AvatarBackend.FirebaseAuthTest do
  use ExUnit.Case, async: true
  alias AvatarBackend.FirebaseAuth

  test "verify_token/1 rejects nil or missing headers" do
    assert FirebaseAuth.verify_token(nil) == {:error, :missing_token}
    assert FirebaseAuth.verify_token("   ") == {:error, :missing_token}
  end

  test "verify_token/1 detects invalid token formats" do
    assert FirebaseAuth.verify_token("invalid_token_without_dots") == {:error, :invalid_token}
    assert FirebaseAuth.verify_token("Bearer invalid.token") == {:error, :invalid_token}
  end

  test "verify_token/1 detects expired tokens" do
    payload = valid_payload(%{"exp" => 946_684_800})
    token = generate_mock_jwt(payload)
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 detects invalid issuer" do
    payload = valid_payload(%{"iss" => "https://securetoken.google.com/wrong-project"})
    token = generate_mock_jwt(payload)
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 detects invalid audience" do
    payload = valid_payload(%{"aud" => "wrong-project"})
    token = generate_mock_jwt(payload)
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 detects stale auth sessions" do
    payload = valid_payload(%{"auth_time" => System.system_time(:second) - 7200})
    token = generate_mock_jwt(payload)
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 rejects invalid subject formats" do
    payload = valid_payload(%{"sub" => "bad uid with spaces"})
    token = generate_mock_jwt(payload)
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 rejects anonymous providers" do
    payload = valid_payload(%{"firebase" => %{"sign_in_provider" => "anonymous"}})
    token = generate_mock_jwt(payload)
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 rejects tokens without auth_time" do
    payload =
      valid_payload(%{})
      |> Map.delete("auth_time")

    token = generate_mock_jwt(payload)
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 rejects unverified email" do
    payload = valid_payload(%{"email_verified" => false})
    token = generate_mock_jwt(payload)
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 accepts valid claims" do
    payload = valid_payload(%{})
    token = generate_mock_jwt(payload)

    assert {:ok, verified_payload} = FirebaseAuth.verify_token("Bearer #{token}")
    assert Map.get(verified_payload, "sub") == "test_user_123"
  end

  defp valid_payload(overrides) do
    now = System.system_time(:second)

    Map.merge(
      %{
        "exp" => now + 3600,
        "iat" => now,
        "auth_time" => now,
        "iss" => "https://securetoken.google.com/shopmore-1e34b",
        "aud" => "shopmore-1e34b",
        "sub" => "test_user_123",
        "email_verified" => true
      },
      overrides
    )
  end

  defp generate_mock_jwt(payload) do
    header =
      %{"alg" => "RS256", "kid" => "mock-kid"}
      |> :json.encode()
      |> IO.iodata_to_binary()
      |> Base.url_encode64(padding: false)

    payload_b64 =
      payload
      |> :json.encode()
      |> IO.iodata_to_binary()
      |> Base.url_encode64(padding: false)

    signature = "mock-signature-hash" |> Base.url_encode64(padding: false)
    "#{header}.#{payload_b64}.#{signature}"
  end
end
