defmodule AvatarBackendWeb.Marketplace.BrowseRoutesTest do
  use ExUnit.Case, async: true

  alias AvatarBackendWeb.Marketplace.BrowseRoutes

  test "collections browse omits page 1 from the query string" do
    assert BrowseRoutes.browse_path(live_action: :index, index_feed: "collections") ==
             "/marketplace"
  end

  test "collections browse keeps filters and page in the query string" do
    assert BrowseRoutes.browse_path(
             live_action: :index,
             index_feed: "collections",
             category: "undead_legion",
             query: "cipher",
             view: "listings",
             browse_sort: "name_asc",
             page: 2
           ) ==
             "/marketplace?category=undead_legion&q=cipher&view=listings&browse_sort=name_asc&page=2"
  end

  test "ending soon and recent sales support page params" do
    assert BrowseRoutes.browse_path(live_action: :ending_soon, index_feed: "soon", page: 3) ==
             "/marketplace/ending-soon?page=3"

    assert BrowseRoutes.browse_path(
             live_action: :recent_sales,
             index_feed: "sales",
             sort: "price_desc",
             page: 2
           ) == "/marketplace/recent-sales?sort=price_desc&page=2"
  end

  test "character listing paths preserve filters and page" do
    assert BrowseRoutes.character_path("cipher_nine",
             tab: :for_sale,
             sort: "price_asc",
             filter: "ending_soon",
             page: 2
           ) ==
             "/marketplace/characters/cipher_nine?sort=price_asc&filter=ending_soon&page=2"
  end
end
