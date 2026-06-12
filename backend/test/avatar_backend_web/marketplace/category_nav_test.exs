defmodule AvatarBackendWeb.Marketplace.CategoryNavTest do
  use ExUnit.Case, async: true

  alias AvatarBackendWeb.Marketplace.CategoryNav

  test "groups categories into compact world tabs" do
    assert {"deep_void", "Depths & Dead"} in CategoryNav.world_tabs()
    assert CategoryNav.categories_for_world("deep_void") == ~w(abyssal_depths dark_arcane voidseekers undead_legion)
  end

  test "derives world from category slug" do
    assert CategoryNav.world_for_category("ronin") == "steel_neon"
    assert CategoryNav.world_for_category("") == "all"
  end

  test "filters characters by world when no specific category is selected" do
    characters = [
      %{"category" => "ronin", "name" => "A"},
      %{"category" => "abyssal_depths", "name" => "B"}
    ]

    assert [%{"name" => "A"}] = CategoryNav.filter_characters(characters, "steel_neon")
  end

  test "shows subcategory row only when a world has multiple categories" do
    refute CategoryNav.show_category_tabs?("all", [])
    refute CategoryNav.show_category_tabs?("mythic", [{"mythic_beasts", "Mythic Beasts"}])

    tabs = CategoryNav.category_tabs("steel_neon", ~w(ronin netrunners wild_frontier brutish_horde))
    assert CategoryNav.show_category_tabs?("steel_neon", tabs)
  end
end
