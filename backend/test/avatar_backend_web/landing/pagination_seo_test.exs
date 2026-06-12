defmodule AvatarBackendWeb.Landing.PaginationSeoTest do
  use ExUnit.Case, async: true

  alias AvatarBackendWeb.Landing.PaginationSeo

  test "head assigns canonical and adjacent links" do
    page_path = &"/collections/page/#{&1}"

    assert PaginationSeo.head_assigns(%{page: 1, total_pages: 3}, page_path) == %{
             canonical_path: "/collections/page/1",
             pagination_prev_path: nil,
             pagination_next_path: "/collections/page/2"
           }

    assert PaginationSeo.head_assigns(%{page: 2, total_pages: 3}, page_path) == %{
             canonical_path: "/collections/page/2",
             pagination_prev_path: "/collections/page/1",
             pagination_next_path: "/collections/page/3"
           }

    assert PaginationSeo.head_assigns(%{page: 3, total_pages: 3}, page_path) == %{
             canonical_path: "/collections/page/3",
             pagination_prev_path: "/collections/page/2",
             pagination_next_path: nil
           }
  end

  test "single page has canonical only" do
    assert PaginationSeo.head_assigns(%{page: 1, total_pages: 1}, fn _ -> "/collections" end) == %{
             canonical_path: "/collections",
             pagination_prev_path: nil,
             pagination_next_path: nil
           }
  end
end
