defmodule AvatarBackend.FirebaseAuthTest do
  use ExUnit.Case, async: true

  alias AvatarBackend.FirebaseAuth
  alias AvatarBackendWeb.AuthHelpers

  test "verify_token/1 rejects nil or missing headers" do
    assert FirebaseAuth.verify_token(nil) == {:error, :missing_token}
    assert FirebaseAuth.verify_token("   ") == {:error, :missing_token}
  end

  test "verify_token/1 detects invalid token formats" do
    assert FirebaseAuth.verify_token("invalid_token_without_dots") == {:error, :invalid_token}
    assert FirebaseAuth.verify_token("Bearer invalid.token") == {:error, :invalid_token}
  end

  test "verify_token/1 detects expired tokens" do
    token = AuthHelpers.mock_firebase_token("test_user_123", %{"exp" => 946_684_800})
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 detects invalid issuer" do
    token =
      AuthHelpers.mock_firebase_token("test_user_123", %{
        "iss" => "https://securetoken.google.com/wrong-project"
      })

    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 detects invalid audience" do
    token = AuthHelpers.mock_firebase_token("test_user_123", %{"aud" => "wrong-project"})
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 detects stale auth sessions" do
    token =
      AuthHelpers.mock_firebase_token("test_user_123", %{
        "auth_time" => System.system_time(:second) - 7200
      })

    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 rejects invalid subject formats" do
    token = AuthHelpers.mock_firebase_token("bad uid with spaces")
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 rejects anonymous providers" do
    token =
      AuthHelpers.mock_firebase_token("test_user_123", %{
        "firebase" => %{"sign_in_provider" => "anonymous"}
      })

    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 rejects non-Google providers" do
    token =
      AuthHelpers.mock_firebase_token("test_user_123", %{
        "firebase" => %{"sign_in_provider" => "password"}
      })

    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 rejects tokens without auth_time" do
    token =
      AuthHelpers.mock_firebase_token("test_user_123")
      |> then(fn full_token ->
        [header, payload, signature] = String.split(full_token, ".")
        decoded = payload |> Base.url_decode64!(padding: false) |> :json.decode()
        updated =
          decoded
          |> Map.delete("auth_time")
          |> :json.encode()
          |> IO.iodata_to_binary()
          |> Base.url_encode64(padding: false)
        "#{header}.#{updated}.#{signature}"
      end)

    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 rejects unverified email" do
    token = AuthHelpers.mock_firebase_token("test_user_123", %{"email_verified" => false})
    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 rejects tokens without email" do
    token =
      AuthHelpers.mock_firebase_token("test_user_123")
      |> then(fn full_token ->
        [header, payload, signature] = String.split(full_token, ".")
        decoded = payload |> Base.url_decode64!(padding: false) |> :json.decode()
        updated =
          decoded
          |> Map.delete("email")
          |> :json.encode()
          |> IO.iodata_to_binary()
          |> Base.url_encode64(padding: false)

        "#{header}.#{updated}.#{signature}"
      end)

    assert FirebaseAuth.verify_token("Bearer #{token}") == {:error, :invalid_token}
  end

  test "verify_token/1 accepts valid claims when signature checks are disabled" do
    token = AuthHelpers.mock_firebase_token("test_user_123")

    assert {:ok, verified_payload} = FirebaseAuth.verify_token("Bearer #{token}")
    assert Map.get(verified_payload, "sub") == "test_user_123"
  end
end
