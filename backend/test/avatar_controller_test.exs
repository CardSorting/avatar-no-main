defmodule AvatarBackendWeb.AvatarControllerTest do
  use AvatarBackendWeb.ConnCase, async: true

  test "rejects unauthenticated avatar requests with 401", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> post("/api/avatar", "{}")

    assert json_response(conn, 401)["error"] == "Unauthorized"
  end

  test "rejects a non-JSON content type with 415", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "text/plain")
      |> post("/api/avatar", "not json")

    assert json_response(conn, 415)["error"] =~ "application/json"
  end

  test "rejects a disallowed cross-origin POST with 403", %{conn: conn} do
    # require_browser_origin is false in test, so an explicitly mismatched origin
    # against a configured origin is what triggers the denial.
    original = Application.get_env(:avatar_backend, :frontend_origin)
    Application.put_env(:avatar_backend, :frontend_origin, "http://localhost:3000")
    on_exit(fn -> Application.put_env(:avatar_backend, :frontend_origin, original) end)

    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> put_req_header("origin", "http://evil.example")
      |> post("/api/avatar", "{}")

    assert json_response(conn, 403)["error"] == "Origin not allowed"
  end
end
