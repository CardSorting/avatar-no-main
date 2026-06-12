defmodule AvatarBackendWeb.LoginLiveTest do
  use AvatarBackendWeb.ConnCase, async: true

  import Phoenix.LiveViewTest

  test "login page renders Google-only sign-in with familiar patterns", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/login")

    assert html =~ "Sign in to Galx"
    assert html =~ "Sign in with Google"
    assert html =~ "landing-page login-page"
    assert html =~ "login-google-btn"
    assert html =~ "Need help signing in?"
    assert html =~ "One Google login for pulls"
    assert html =~ "galx-footer-minimal"
    assert html =~ "← Home"
    refute html =~ "Get Started"
    refute html =~ "email-sign-in"
    refute html =~ "Sign in with email"
  end

  test "login page adapts copy for return_to destinations", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/login?return_to=/marketplace/sell")

    assert html =~ "Sign in to list avatars for sale"
    assert html =~ "Listing avatars requires a signed-in Google account"
    assert html =~ ~s(data-return-to="/marketplace/sell")
  end
end
