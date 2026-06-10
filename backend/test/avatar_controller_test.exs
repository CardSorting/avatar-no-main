defmodule AvatarBackendWeb.AvatarControllerTest do
  use AvatarBackendWeb.ConnCase, async: true

  test "rejects avatar requests without auth headers", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> post("/api/avatar", Jason.encode!(%{"prompt" => "test"}))

    assert json_response(conn, 401)["error"] == "Unauthorized"
  end

  test "accepts avatar requests with a valid Firebase token", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> auth_conn()
      |> post("/api/avatar", Jason.encode!(%{"prompt" => "test"}))

    refute conn.status == 401
  end

  test "rejects a non-JSON content type with 415", %{conn: conn} do
    conn =
      conn
      |> auth_conn()
      |> put_req_header("content-type", "text/plain")
      |> post("/api/avatar", "not json")

    assert json_response(conn, 415)["error"] =~ "application/json"
  end
end
