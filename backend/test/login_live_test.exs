defmodule AvatarBackendWeb.LoginLiveTest do
  use AvatarBackendWeb.ConnCase, async: true

  import Phoenix.LiveViewTest

  test "login page renders Google sign-in only", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/login")
    assert html =~ "Welcome back"
    assert html =~ "Continue with Google"
    assert html =~ "landing-page login-page"
    assert html =~ "landing-header"
    refute html =~ "email-sign-in"
    refute html =~ "Sign in with email"
  end
end
