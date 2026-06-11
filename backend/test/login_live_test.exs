defmodule AvatarBackendWeb.LoginLiveTest do
  use AvatarBackendWeb.ConnCase, async: true

  import Phoenix.LiveViewTest

  test "login page renders", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/login")
    assert html =~ "Sign in"
  end
end
