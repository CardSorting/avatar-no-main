defmodule AvatarBackendWeb.LoginLiveTest do
  use AvatarBackendWeb.ConnCase, async: true

  import Phoenix.LiveViewTest

  test "login page renders Google-only sign-in with familiar patterns", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/login")

    assert html =~ "Sign in to Galx"
    assert html =~ "Sign in with Google"
    assert html =~ "landing-page login-page"
    assert html =~ "login-google-btn"
    assert html =~ "How sign-in works"
    assert html =~ "Browse collections without signing in"
    assert html =~ "galx-footer-minimal"
    assert html =~ "← Home"
    refute html =~ "Get Started"
    refute html =~ "email-sign-in"
    refute html =~ "Sign in with email"
    refute html =~ "Continue with Google"
  end
end
