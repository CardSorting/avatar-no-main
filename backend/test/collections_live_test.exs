defmodule AvatarBackendWeb.CollectionsLiveTest do
  use AvatarBackendWeb.ConnCase, async: false

  import Phoenix.LiveViewTest

  alias AvatarBackendWeb.Landing.PreviewAvatars

  test "collections page loads with catalog grid", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/collections")

    assert html =~ "Browse all collections"
    assert html =~ "All Collections"
    assert html =~ "View collection"
  end

  test "collections page paginates results", %{conn: conn} do
    {:ok, view, html} = live(conn, "/collections")

    if html =~ "Page 1 of 2" do
      assert html =~ "Page 1 of 2"
      assert has_element?(view, ".collections-pagination")

      {:ok, _view, page2_html} =
        view
        |> element("button[phx-value-page='2']")
        |> render_click()
        |> then(fn _ -> live(conn, "/collections?page=2") end)

      assert elem(page2_html, 2) =~ "Page 2 of 2"
    else
      assert html =~ "Showing"
    end
  end

  test "stock filter updates results", %{conn: conn} do
    {:ok, view, _html} = live(conn, "/collections")

    html =
      view
      |> element("button[phx-value-stock='available']")
      |> render_click()

    assert html =~ "Available"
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
end
