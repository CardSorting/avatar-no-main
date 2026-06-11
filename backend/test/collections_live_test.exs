defmodule AvatarBackendWeb.CollectionsLiveTest do
  use AvatarBackendWeb.ConnCase, async: false

  import Phoenix.LiveViewTest

  alias AvatarBackend.Gacha
  alias AvatarBackendWeb.Landing.{CollectionsRoutes, PreviewAvatars}

  test "collections page loads with catalog grid", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/collections")

    assert html =~ "All Collections"
    assert html =~ "View collection"
  end

  test "canonical stock filter path loads", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/collections/stock/available")

    assert html =~ "Available Collections"
    assert html =~ ~s(href="/collections/stock/available")
  end

  test "legacy query params redirect to canonical path", %{conn: conn} do
    assert {:error, {:live_redirect, %{to: "/collections/stock/available/page/2"}}} =
             live(conn, "/collections?stock=available&page=2")
  end

  test "pagination uses canonical page paths", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/collections/page/2")

    if html =~ "Page 2 of" do
      assert html =~ ~s(href="/collections/page/2")
      assert html =~ ~s(rel="prev")
    else
      assert html =~ "Showing"
    end
  end

  test "stock filter links are crawlable anchors", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/collections")

    assert html =~ ~s(href="/collections/stock/available")
    assert html =~ ~s(href="/collections/stock/sold-out")
  end

  test "preview avatars paginate helper clamps page", _ctx do
    avatars = for i <- 1..8, do: %{id: "c#{i}", status: "live"}

    page1 = PreviewAvatars.paginate(avatars, 1, 3)
    assert length(page1.items) == 3
    assert page1.total_pages == 3

    page_high = PreviewAvatars.paginate(avatars, 99, 3)
    assert page_high.page == 3
    assert length(page_high.items) == 2
  end

  test "routes build category paths from banner data" do
    {:ok, banner} = Gacha.rotation_banner()
    category = hd(banner.characters).category

    path = CollectionsRoutes.to_path("all", category, 1)
    assert path =~ "/collections/category/"
    assert path =~ String.replace(category, "_", "-")
  end
end
