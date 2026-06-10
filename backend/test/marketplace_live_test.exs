defmodule AvatarBackendWeb.MarketplaceLiveTest do
  use AvatarBackendWeb.ConnCase, async: false

  import Phoenix.LiveViewTest

  alias AvatarBackend.Gacha.{Catalog, Registry, Stock}
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.Store.InMemory

  setup do
    Stock.reset()
    Registry.reset()
    InMemory.reset()
    Marketplace.reset()
    :ok
  end

  test "guest marketplace home shows sign-in prompt", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/marketplace")

    assert html =~ "Sign in to bid or sell"
    assert html =~ "Closing soon"
  end

  test "guest listing detail shows bid sign-in CTA", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("lv-seller")

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{"collectibleId" => collectible_id, "startPrice" => 55})

    path = "/marketplace/characters/#{character.id}/listings/#{auction["id"]}"
    {:ok, _view, html} = live(conn, path)

    assert html =~ "Sign in" or html =~ "/login"
  end

  test "signed-in user sees my activity tab content", %{conn: conn} do
    uid = "lv-my-user"
    conn = conn |> init_test_session(%{"firebase_uid" => uid, "user_email" => "test@example.com"})

    {:ok, _view, html} = live(conn, "/marketplace/my")

    assert html =~ "My activity" or html =~ "Selling" or html =~ "Winning"
  end

  test "listing detail includes live countdown hook for active auction", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("lv-listing")

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 75,
               "durationSeconds" => 3600
             })

    path = "/marketplace/characters/#{character.id}/listings/#{auction["id"]}"
    {:ok, _view, html} = live(conn, path)

    assert html =~ "phx-hook=\"MarketplaceCountdown\""
    assert html =~ "data-ends-at="
    assert html =~ "Time left:"
  end

  test "ending soon page loads for guests", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/marketplace/ending-soon")
    assert html =~ "Closing soon"
  end

  defp seed_collected_avatar(uid) do
    {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    variation = hd(character.variations)
    batch_id = "batch_#{uid}"

    {:ok, collectible_id} =
      Registry.claim_instance(character.id, variation.id, uid, %{
        display_name: "#{character.name} — #{variation.name}",
        character_name: character.name,
        variation_name: variation.name
      })

    :ok = Registry.attach_batch(collectible_id, batch_id)
    :ok = Registry.finalize(batch_id, "https://cdn.example.com/#{collectible_id}.png")

    {uid, collectible_id, character}
  end
end
