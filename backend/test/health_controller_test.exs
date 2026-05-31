defmodule AvatarBackendWeb.HealthControllerTest do
  use AvatarBackendWeb.ConnCase, async: true

  test "GET /health returns the service descriptor", %{conn: conn} do
    conn = get(conn, "/health")
    body = json_response(conn, 200)

    assert body["status"] == "ok"
    assert body["auth"] == "firebase"
    assert body["realtime"] == "phoenix_pubsub"
  end

  test "/health carries the baseline security headers", %{conn: conn} do
    conn = get(conn, "/health")
    assert get_resp_header(conn, "x-content-type-options") == ["nosniff"]
    assert get_resp_header(conn, "x-frame-options") == ["DENY"]
    assert get_resp_header(conn, "referrer-policy") == ["no-referrer"]
  end
end
