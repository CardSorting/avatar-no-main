defmodule AvatarBackendWeb.Landing.CollectionsRoutesTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Gacha
  alias AvatarBackendWeb.Landing.CollectionsRoutes

  setup do
    {:ok, banner} = Gacha.rotation_banner()
    [banner: banner]
  end

  test "to_path omits default filters", _ctx do
    assert CollectionsRoutes.to_path("all", "all", 1) == "/collections"
  end

  test "to_path builds stock segment", _ctx do
    assert CollectionsRoutes.to_path("available", "all", 1) == "/collections/stock/available"
    assert CollectionsRoutes.to_path("sold_out", "all", 1) == "/collections/stock/sold-out"
  end

  test "to_path builds category slug segment", %{banner: banner} do
    category = hd(banner.characters).category

    assert CollectionsRoutes.to_path("all", category, 1) ==
             "/collections/category/#{String.replace(category, "_", "-")}"
  end

  test "to_path builds combined filters and page", %{banner: banner} do
    category = hd(banner.characters).category

    assert CollectionsRoutes.to_path("available", category, 2) ==
             "/collections/stock/available/category/#{String.replace(category, "_", "-")}/page/2"
  end

  test "parse_path reads canonical segments", %{banner: banner} do
    category = hd(banner.characters).category
    slug = String.replace(category, "_", "-")

    assert %{stock: "available", category: ^category, page: 2} =
             CollectionsRoutes.parse(%{"path" => "stock/available/category/#{slug}/page/2"}, banner)
  end

  test "legacy_query? detects old query params", _ctx do
    assert CollectionsRoutes.legacy_query?(%{"stock" => "all"})
    refute CollectionsRoutes.legacy_query?(%{"path" => "stock/available"})
    refute CollectionsRoutes.legacy_query?(%{})
  end

  test "parse legacy query params", %{banner: banner} do
    category = hd(banner.characters).category

    assert %{stock: "available", category: ^category, page: 2} =
             CollectionsRoutes.parse(
               %{"stock" => "available", "category" => category, "page" => "2"},
               banner
             )
  end
end
