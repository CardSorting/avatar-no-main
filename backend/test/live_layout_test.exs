defmodule AvatarBackendWeb.LiveLayoutTest do
  use AvatarBackendWeb.ConnCase, async: true

  import Phoenix.LiveViewTest

  @app_layout_routes [
    "/login",
    "/marketplace",
    "/marketplace/ending-soon",
    "/marketplace/recent-sales",
    "/legal/terms",
    "/legal/privacy",
    "/legal/marketplace"
  ]

  for route <- @app_layout_routes do
    test "GET #{route} renders without layout assign errors", %{conn: conn} do
      {:ok, _view, html} = live(conn, unquote(route))
      refute html =~ "Internal Server Error"
    end
  end
end
