defmodule AvatarBackendWeb.Pagination.LiveTest do
  use ExUnit.Case, async: true

  alias AvatarBackendWeb.Pagination.Live, as: PaginationLive
  alias AvatarBackendWeb.PaginationSeo

  test "finalize redirects when page was clamped" do
    socket = %Phoenix.LiveView.Socket{assigns: %{__changed__: %{}, flash: %{}}}

    pagination = %{page: 1, per_page: 6, total: 10, total_pages: 2, items: []}

    assert {:redirect, "/page/1"} =
             PaginationLive.finalize(socket, "99", pagination, fn page -> "/page/#{page}" end)
  end

  test "finalize redirects on invalid page params" do
    socket = %Phoenix.LiveView.Socket{assigns: %{__changed__: %{}, flash: %{}}}
    pagination = %{page: 1, per_page: 6, total: 10, total_pages: 2, items: []}

    assert {:redirect, "/page/1"} =
             PaginationLive.finalize(socket, "abc", pagination, fn page -> "/page/#{page}" end)
  end

  test "finalize redirects redundant ?page=1 to canonical first page" do
    socket = %Phoenix.LiveView.Socket{assigns: %{__changed__: %{}, flash: %{}}}
    pagination = %{page: 1, per_page: 6, total: 10, total_pages: 2, items: []}

    assert {:redirect, "/browse"} =
             PaginationLive.finalize(socket, "1", pagination, fn 1 -> "/browse" end)
  end

  test "finalize assigns pagination view and SEO head links" do
    socket = %Phoenix.LiveView.Socket{assigns: %{__changed__: %{}, flash: %{}}}

    pagination = %{
      page: 2,
      per_page: 6,
      total: 14,
      total_pages: 3,
      items: [1, 2]
    }

    assert {:ok, socket} =
             PaginationLive.finalize(socket, "2", pagination, fn page -> "/page/#{page}" end)

    assert socket.assigns.pagination == pagination
    assert socket.assigns.paginated_items == [1, 2]
    assert socket.assigns.canonical_path == "/page/2"
    assert socket.assigns.pagination_prev_path == "/page/1"
    assert socket.assigns.pagination_next_path == "/page/3"
  end

  test "assign_view clears SEO when there are no items" do
    socket = %Phoenix.LiveView.Socket{
      assigns: %{
        __changed__: %{},
        flash: %{},
        canonical_path: "/old",
        pagination_prev_path: "/old-prev",
        pagination_next_path: "/old-next"
      }
    }

    pagination = %{page: 1, per_page: 6, total: 0, total_pages: 1, items: []}

    socket = PaginationLive.assign_view(socket, pagination, fn _ -> "/page/1" end)

    assert socket.assigns.canonical_path == nil
    assert socket.assigns.pagination_prev_path == nil
    assert socket.assigns.pagination_next_path == nil
  end

  test "clear removes SEO head assigns" do
    socket = %Phoenix.LiveView.Socket{
      assigns: %{
        __changed__: %{},
        flash: %{},
        canonical_path: "/page/2",
        pagination_prev_path: "/page/1",
        pagination_next_path: "/page/3"
      }
    }

    socket = PaginationLive.clear(socket)

    assert socket.assigns.canonical_path == nil
    assert socket.assigns.pagination_prev_path == nil
    assert socket.assigns.pagination_next_path == nil
  end

  test "PaginationSeo omits prev and next on a single page" do
    assert PaginationSeo.head_assigns(%{page: 1, total_pages: 1}, fn _ -> "/only" end) == %{
             canonical_path: "/only",
             pagination_prev_path: nil,
             pagination_next_path: nil
           }
  end
end
