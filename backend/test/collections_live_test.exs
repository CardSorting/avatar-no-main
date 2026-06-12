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

  test "pagination nav marks the active page without linking it", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/collections/page/2")

    if html =~ "Page 2 of" do
      assert html =~ ~s(aria-current="page")
      assert html =~ ~s(aria-labelledby="collections-results-status")
      assert html =~ ~s(<ul class="pagination-list">)
      assert html =~ ~s(aria-live="polite")
      assert html =~ ~s(<span class="pagination-num active" aria-current="page" aria-label="Page 2">)
    end
  end

  test "pagination on first page disables the previous control", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/collections")

    if html =~ "collections-pagination" do
      assert html =~ ~s|aria-label="Previous page (unavailable)"|
      assert html =~ ~s(aria-disabled="true")
    end
  end

  test "invalid page segment redirects to canonical path", %{conn: conn} do
    assert {:error, {:live_redirect, %{to: path}}} = live(conn, "/collections/page/abc")
    refute path =~ "abc"
  end

  test "out-of-range page redirects to canonical clamped path", %{conn: conn} do
    {:ok, banner} = Gacha.rotation_banner()
    avatars = PreviewAvatars.from_banner(banner)
    clamped = PreviewAvatars.paginate(avatars, 9999)
    expected = CollectionsRoutes.to_path("all", "all", clamped.page)

    assert {:error, {:live_redirect, %{to: ^expected}}} = live(conn, "/collections/page/9999")
  end

  test "pagination emits canonical and adjacent page links in head", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/collections/page/2")

    if html =~ "Page 2 of" do
      assert html =~ ~s(<link rel="canonical" href="/collections/page/2")
      assert html =~ ~s(<link rel="prev" href="/collections")
      assert html =~ ~s(<link rel="next" href="/collections/page/3")
    end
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

  test "guest header links preserve collections filter path for sign-in", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/collections/stock/available")

    return_to = URI.encode_www_form("/collections/stock/available")

    assert html =~ ~s(href="/login?return_to=#{return_to}")
    assert html =~ "Sign in to pull"
  end

  test "routes build category paths from banner data" do
    {:ok, banner} = Gacha.rotation_banner()
    category = hd(banner.characters).category

    path = CollectionsRoutes.to_path("all", category, 1)
    assert path =~ "/collections/category/"
    assert path =~ String.replace(category, "_", "-")
  end
end
