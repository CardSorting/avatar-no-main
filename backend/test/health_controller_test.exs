defmodule AvatarBackendWeb.HealthControllerTest do
  use AvatarBackendWeb.ConnCase, async: true

  test "GET /health returns the service descriptor", %{conn: conn} do
    conn = get(conn, "/health")
    body = json_response(conn, 200)

    assert body["status"] == "ok"
    assert body["mode"] == "headless"
    assert body["auth"] == "firebase"
    assert body["credits"] == "ledger"
    assert body["ledgerStore"] == "file"
    assert body["ledger"]["integrity"] == "ok"
    assert is_integer(body["ledger"]["entries"])
  end

  test "/health carries the baseline security headers", %{conn: conn} do
    conn = get(conn, "/health")
    assert get_resp_header(conn, "x-content-type-options") == ["nosniff"]
    assert get_resp_header(conn, "x-frame-options") == ["DENY"]
    assert get_resp_header(conn, "referrer-policy") == ["no-referrer"]
  end
end
