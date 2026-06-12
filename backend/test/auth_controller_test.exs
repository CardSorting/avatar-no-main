defmodule AvatarBackendWeb.AuthControllerTest do
  use AvatarBackendWeb.ConnCase, async: true

  alias AvatarBackendWeb.AuthHelpers

  test "creates a session from a valid Google token", %{conn: conn} do
    token = AuthHelpers.mock_firebase_token("google-user-1", %{"email" => "user@gmail.com"})

    conn =
      post(conn, "/auth/session", %{
        "idToken" => token
      })

    assert json_response(conn, 200) == %{"ok" => true, "uid" => "google-user-1"}
    assert get_session(conn, :firebase_uid) == "google-user-1"
    assert get_session(conn, :user_email) == "user@gmail.com"
    assert is_integer(get_session(conn, :authenticated_at))
    refute get_session(conn, :id_token)
  end

  test "rejects invalid tokens", %{conn: conn} do
    conn = post(conn, "/auth/session", %{"idToken" => "not-a-real-token"})
    assert json_response(conn, 401)["error"] =~ "Invalid or expired"
  end

  test "rejects missing idToken", %{conn: conn} do
    conn = post(conn, "/auth/session", %{})
    assert json_response(conn, 400)["error"] =~ "Missing idToken"
  end

  test "deletes the session", %{conn: conn} do
    token = AuthHelpers.mock_firebase_token("google-user-2")

    conn =
      conn
      |> post("/auth/session", %{"idToken" => token})
      |> delete("/auth/session")

    assert response(conn, 204)
    assert conn.private[:plug_session_info] == :drop
  end
end
