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
end
