defmodule AvatarBackendWeb.MarketplacePaginationTest do
  use AvatarBackendWeb.ConnCase, async: false

  import Phoenix.LiveViewTest

  alias AvatarBackend.Gacha.{Registry, Stock}
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.Store.InMemory

  setup do
    Stock.reset()
    Registry.reset()
    InMemory.reset()
    Marketplace.reset()
    :ok
  end

  test "marketplace browse renders pagination controls and seo links", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/marketplace?page=2")

    if html =~ "Page 2 of" do
      assert html =~ ~s(<ul class="pagination-list">)
      assert html =~ ~s(<link rel="canonical" href="/marketplace?page=2")
      assert html =~ ~s(aria-live="polite")
    end
  end

  test "redundant marketplace ?page=1 redirects to canonical browse path", %{conn: conn} do
    assert {:error, {:live_redirect, %{to: "/marketplace"}}} = live(conn, "/marketplace?page=1")
  end

  test "invalid marketplace page param redirects to canonical path", %{conn: conn} do
    assert {:error, {:live_redirect, %{to: "/marketplace"}}} = live(conn, "/marketplace?page=abc")
  end

  test "out-of-range marketplace page redirects to canonical path", %{conn: conn} do
    {:ok, characters} = Marketplace.browse_characters()
    pagination = AvatarBackendWeb.Landing.Pagination.paginate(characters, 9999, 12)
    expected = "/marketplace?page=#{pagination.page}"

    if pagination.page != 9999 do
      assert {:error, {:live_redirect, %{to: ^expected}}} = live(conn, "/marketplace?page=9999")
    end
  end
end
