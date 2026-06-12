defmodule AvatarBackendWeb.LegalLiveTest do
  use AvatarBackendWeb.ConnCase, async: true

  import Phoenix.LiveViewTest

  test "terms page loads with policy notice", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/legal/terms")

    assert html =~ "Terms of service"
    assert html =~ "Policy notice"
    assert html =~ "Virtual credits"
    assert html =~ "landing-page legal-page"
    assert html =~ "landing-header"
  end

  test "privacy page loads", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/legal/privacy")

    assert html =~ "Privacy policy"
    assert html =~ "Firebase"
    assert html =~ "OpenRouter"
  end

  test "marketplace rules page loads", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/legal/marketplace")

    assert html =~ "Marketplace rules"
    assert html =~ "English auctions"
    assert html =~ "before the first bid"
  end

  test "legal nav links to all policy pages", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/legal/terms")

    assert html =~ "/legal/privacy"
    assert html =~ "/legal/marketplace"
  end

  test "guest header preserves legal page for sign-in", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/legal/privacy")

    assert html =~ ~s(href="/login?return_to=#{URI.encode_www_form("/legal/privacy")}")
  end
end
