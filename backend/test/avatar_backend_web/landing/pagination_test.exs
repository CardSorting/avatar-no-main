defmodule AvatarBackendWeb.Landing.PaginationTest do
  use ExUnit.Case, async: true

  alias AvatarBackendWeb.Landing.Pagination

  describe "page_items/2" do
    test "empty for non-positive totals" do
      assert Pagination.page_items(1, 0) == []
      assert Pagination.page_items(1, -1) == []
    end

    test "single page" do
      assert Pagination.page_items(1, 1) == [{:page, 1}]
    end

    test "shows every page when total fits the window" do
      assert Pagination.page_items(1, 5) == Enum.map(1..5, &{:page, &1})
      assert Pagination.page_items(4, 7) == Enum.map(1..7, &{:page, &1})
    end

    test "near the start" do
      assert Pagination.page_items(1, 10) == [
               {:page, 1},
               {:page, 2},
               {:gap, 3, 9},
               {:page, 10}
             ]

      assert Pagination.page_items(2, 10) == [
               {:page, 1},
               {:page, 2},
               {:page, 3},
               {:gap, 4, 9},
               {:page, 10}
             ]
    end

    test "in the middle" do
      assert Pagination.page_items(5, 10) == [
               {:page, 1},
               {:gap, 2, 3},
               {:page, 4},
               {:page, 5},
               {:page, 6},
               {:gap, 7, 9},
               {:page, 10}
             ]
    end

    test "near the end" do
      assert Pagination.page_items(10, 10) == [
               {:page, 1},
               {:gap, 2, 8},
               {:page, 9},
               {:page, 10}
             ]

      assert Pagination.page_items(9, 10) == [
               {:page, 1},
               {:gap, 2, 7},
               {:page, 8},
               {:page, 9},
               {:page, 10}
             ]
    end

    test "expands a one-page gap into a link" do
      assert Pagination.page_items(3, 8) == [
               {:page, 1},
               {:page, 2},
               {:page, 3},
               {:page, 4},
               {:gap, 5, 7},
               {:page, 8}
             ]
    end

    test "clamps out-of-range current pages" do
      assert Pagination.page_items(0, 10) == Pagination.page_items(1, 10)
      assert Pagination.page_items(99, 10) == Pagination.page_items(10, 10)
    end

    test "always includes first, last, and current page" do
      for total <- 2..40, page <- 1..total do
        numbers = Pagination.page_items(page, total) |> Pagination.page_numbers()

        assert 1 in numbers
        assert total in numbers
        assert page in numbers
        assert numbers == Enum.uniq(numbers)
        assert numbers == Enum.sort(numbers)
      end
    end

    test "gaps only appear for ranges of two or more pages" do
      for total <- 2..40, page <- 1..total do
        Enum.each(Pagination.page_items(page, total), fn
          {:gap, from, to} -> assert to - from >= 1
          {:page, _} -> :ok
        end)
      end
    end

    test "parse_page_request rejects malformed values" do
      assert Pagination.parse_page_request(nil) == {:ok, 1}
      assert Pagination.parse_page_request("2") == {:ok, 2}
      assert Pagination.parse_page_request("abc") == :invalid
      assert Pagination.parse_page_request("2abc") == :invalid
      assert Pagination.parse_page_request("0") == :invalid
    end

    test "redundant_first_page_param? detects canonical cleanup" do
      assert Pagination.redundant_first_page_param?("1", 1)
      assert Pagination.redundant_first_page_param?(1, 1)
      refute Pagination.redundant_first_page_param?(nil, 1)
      refute Pagination.redundant_first_page_param?("2", 2)
    end

    test "show_first_last? follows the shared threshold" do
      refute Pagination.show_first_last?(7)
      assert Pagination.show_first_last?(8)
    end

    test "needs_redirect? when requested page was clamped" do
      refute Pagination.needs_redirect?(2, %{page: 2})
      assert Pagination.needs_redirect?(99, %{page: 3})
    end

    test "summary formats result ranges" do
      assert Pagination.summary(%{total: 0, page: 1, per_page: 6, total_pages: 1}, "collections") ==
               "No collections"

      assert Pagination.summary(%{total: 14, page: 2, per_page: 6, total_pages: 3}, "listings") ==
               "Showing 7–12 of 14 listings · Page 2 of 3"
    end

    test "paginate slices in-memory lists" do
      items = Enum.to_list(1..10)
      page = Pagination.paginate(items, 2, 4)

      assert page.items == [5, 6, 7, 8]
      assert page.page == 2
      assert page.total == 10
      assert page.total_pages == 3
    end

    test "respects sibling and boundary options" do
      assert Pagination.page_items(10, 20, sibling_count: 2, boundary_count: 2) == [
               {:page, 1},
               {:page, 2},
               {:gap, 3, 7},
               {:page, 8},
               {:page, 9},
               {:page, 10},
               {:page, 11},
               {:page, 12},
               {:gap, 13, 18},
               {:page, 19},
               {:page, 20}
             ]
    end
  end
end
