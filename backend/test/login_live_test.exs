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

  test "login page adapts copy for forge cases return_to", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/login?return_to=/forge/cases")

    assert html =~ "Sign in to browse all cases"
    assert html =~ "Browse and open packs after signing in with Google."
    assert html =~ ~s(data-return-to="/forge/cases")
  end

  test "login page adapts copy for marketplace listing bids", %{conn: conn} do
    return_to = "/marketplace/characters/cipher_nine/listings/auc_test"
    {:ok, _view, html} = live(conn, "/login?" <> URI.encode_query(%{"return_to" => return_to}))

    assert html =~ "Sign in to place a bid"
    assert html =~ "Place bids with credits once you&#39;re signed in with Google."
    assert html =~ ~s(data-return-to="#{return_to}")
  end

  test "login page adapts copy for batch return_to", %{conn: conn} do
    return_to = "/batches/batch_abc123"
    {:ok, _view, html} = live(conn, "/login?" <> URI.encode_query(%{"return_to" => return_to}))

    assert html =~ "Sign in to view your batch"
    assert html =~ "Batch progress and reveals are saved to your account."
    assert html =~ ~s(data-return-to="#{return_to}")
  end

  test "login page adapts copy for collections return_to", %{conn: conn} do
    return_to = "/collections/stock/available/category/undead-legion/page/2"
    {:ok, _view, html} = live(conn, "/login?" <> URI.encode_query(%{"return_to" => return_to}))

    assert html =~ "Sign in to browse collections"
    assert html =~ "Browse collections freely"
    assert html =~ ~s(data-return-to="#{return_to}")
  end

  test "login page accepts home return_to", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/login?" <> URI.encode_query(%{"return_to" => "/"}))

    assert html =~ "Sign in to Galx"
    assert html =~ ~s(data-return-to="/")
  end

  test "login bootstrap timeout surfaces retry guidance", %{conn: conn} do
    {:ok, view, _html} = live(conn, "/login")
    Process.sleep(100)
    html = render(view)

    assert html =~ "Google sign-in is taking longer than expected"
    assert html =~ "id=\"google-sign-in\""
  end
end
