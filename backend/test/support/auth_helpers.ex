defmodule AvatarBackendWeb.AuthHelpers do
  @moduledoc false

  def auth_conn(conn, uid \\ "test-user") do
    Plug.Conn.put_req_header(conn, "authorization", "Bearer #{mock_firebase_token(uid)}")
  end

  def session_conn(conn, uid \\ "test-user", opts \\ []) do
    email = Keyword.get(opts, :email, "#{uid}@example.com")
    now = System.system_time(:second)

    Phoenix.ConnTest.init_test_session(conn, %{
      "firebase_uid" => uid,
      "user_email" => email,
      "authenticated_at" => now
    })
  end

  def mock_firebase_token(uid, overrides \\ %{}) do
    now = System.system_time(:second)

    payload =
      Map.merge(
        %{
          "exp" => now + 3600,
          "iat" => now,
          "auth_time" => now,
          "iss" => "https://securetoken.google.com/shopmore-1e34b",
          "aud" => "shopmore-1e34b",
          "sub" => uid,
          "email" => "#{uid}@example.com",
          "email_verified" => true,
          "firebase" => %{"sign_in_provider" => "google.com"}
        },
        overrides
      )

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
