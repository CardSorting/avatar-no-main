defmodule AvatarBackendWeb.MarketplaceLiveTest do
  use AvatarBackendWeb.ConnCase, async: false

  import Phoenix.LiveViewTest

  alias AvatarBackend.Credits
  alias AvatarBackend.Gacha.{Catalog, Registry, Stock}
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.Store.InMemory
  alias AvatarBackendWeb.AuthHelpers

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
    assert html =~ ~s(href="/login?return_to=#{URI.encode_www_form("/marketplace")}")
  end

  test "guest sell page redirects to login with return path", %{conn: conn} do
    assert {:error, {:live_redirect, %{to: to, flash: flash}}} = live(conn, "/marketplace/sell")

    assert to =~ "return_to="
    assert to =~ URI.encode_www_form("/marketplace/sell")
    assert flash["info"] =~ "Sign in with Google to continue."
  end

  test "stale session on sell redirects with expiry message", %{conn: conn} do
    stale_at = System.system_time(:second) - 7200

    conn =
      conn
      |> init_test_session(%{
        "firebase_uid" => "stale-seller",
        "user_email" => "stale@example.com",
        "authenticated_at" => stale_at
      })

    assert {:error, {:live_redirect, %{to: to, flash: flash}}} = live(conn, "/marketplace/sell")

    assert to =~ "return_to="
    assert to =~ URI.encode_www_form("/marketplace/sell")
    assert flash["info"] =~ "Your session expired. Sign in again with Google."
  end

  test "stale session on my activity redirects with expiry message", %{conn: conn} do
    stale_at = System.system_time(:second) - 7200

    conn =
      conn
      |> init_test_session(%{
        "firebase_uid" => "stale-buyer",
        "user_email" => "stale@example.com",
        "authenticated_at" => stale_at
      })

    assert {:error, {:live_redirect, %{to: to, flash: flash}}} = live(conn, "/marketplace/my")

    assert to =~ "return_to="
    assert to =~ URI.encode_www_form("/marketplace/my")
    assert flash["info"] =~ "Your session expired. Sign in again with Google."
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
    conn = AuthHelpers.session_conn(conn, uid, email: "test@example.com")

    {:ok, _view, html} = live(conn, "/marketplace/my")

    assert html =~ "My activity"
    assert html =~ "Selling"
    assert html =~ "Purchases"
    assert html =~ "Sales"
    assert html =~ "My avatars"
  end

  test "signed-in user with no avatars sees getting started guide", %{conn: conn} do
    uid = "lv-new-user"
    conn = AuthHelpers.session_conn(conn, uid, email: "new@example.com")

    {:ok, _view, html} = live(conn, "/marketplace")

    assert html =~ "Your first avatar"
    assert html =~ "Open a pack in the Forge"
  end

  test "placing a bid updates winning count badge on my activity tab", %{conn: conn} do
    buyer = "lv-bid-badge"
    {seller, collectible_id, character} = seed_collected_avatar("lv-bid-seller")

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 60
             })

    assert {:ok, _} = Credits.get_user_credits(buyer, nil)

    conn = AuthHelpers.session_conn(conn, buyer, email: "bidder@example.com")

    path = "/marketplace/characters/#{character.id}/listings/#{auction["id"]}"
    {:ok, view, _html} = live(conn, path)

    view
    |> form("form[phx-submit='place_bid']", %{amount: "60"})
    |> render_submit()

    {:ok, _view, html} = live(conn, "/marketplace/my?tab=winning")
    assert html =~ "Winning"
  end

  test "signed-in marketplace home shows inventory quick bar when user owns avatars", %{conn: conn} do
    uid = "lv-inventory"
    conn = AuthHelpers.session_conn(conn, uid, email: "test@example.com")
    {_seller, _collectible_id, _character} = seed_collected_avatar(uid)

    {:ok, _view, html} = live(conn, "/marketplace")

    assert html =~ "Your inventory"
    assert html =~ "My avatars"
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
    assert html =~ "data-countdown-face"
    assert html =~ "Time left:"
  end

  test "ending soon page loads for guests", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/marketplace/ending-soon")
    assert html =~ "Closing soon"
  end

  test "signed-in user places bid via quick_bid", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("lv-sell")
    buyer = "lv-bidder"
    start_price = 60

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => start_price
             })

    assert {:ok, _} = Credits.get_user_credits(buyer, nil)

    conn = AuthHelpers.session_conn(conn, buyer, email: "bidder@example.com")

    path = "/marketplace/characters/#{character.id}/listings/#{auction["id"]}"
    {:ok, view, _html} = live(conn, path)

    view |> element("button.marketplace-quick-bid") |> render_click()

    html = render(view)
    assert html =~ "high bidder"
    assert html =~ Integer.to_string(start_price)
  end

  test "listing detail shows outbid flash when another user bids via PubSub", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("lv-outbid-seller")
    buyer_a = "lv-outbid-a"
    buyer_b = "lv-outbid-b"
    start_price = 45

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => start_price
             })

    assert {:ok, _} = Credits.get_user_credits(buyer_a, nil)
    assert {:ok, _} = Credits.get_user_credits(buyer_b, nil)
    assert {:ok, _} = Marketplace.place_bid(buyer_a, character.id, auction["id"], start_price)

    conn_a = AuthHelpers.session_conn(conn, buyer_a, email: "a@example.com")

    path = "/marketplace/characters/#{character.id}/listings/#{auction["id"]}"
    {:ok, view, _html} = live(conn_a, path)

    assert {:ok, _} = Marketplace.place_bid(buyer_b, character.id, auction["id"], start_price + 1)

    html = render(view)
    assert html =~ "outbid"
    assert html =~ Integer.to_string(start_price + 1)
  end

  test "recent sales page loads for guests", %{conn: conn} do
    {:ok, _view, html} = live(conn, "/marketplace/recent-sales")
    assert html =~ "Recent sales"
  end

  test "signed-in user creates listing from sell page", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("lv-sell-flow")
    start_price = 85

    conn =
      AuthHelpers.session_conn(conn, seller, email: "seller@example.com")

    {:ok, view, html} = live(conn, "/marketplace/sell")
    assert html =~ "Sell an avatar"
    assert html =~ "Start auction"

    {:ok, view, _html} =
      view
      |> form(".marketplace-sell-form", %{
        "collectibleId" => collectible_id,
        "startPrice" => Integer.to_string(start_price)
      })
      |> render_submit()
      |> follow_redirect(conn)

    html = render(view)
    assert html =~ Integer.to_string(start_price)
    assert html =~ character.name
  end

  test "seller sees first bid flash on my activity via PubSub", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("lv-seller-bid")
    buyer = "lv-first-bidder"
    start_price = 50

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => start_price
             })

    conn_seller = AuthHelpers.session_conn(conn, seller, email: "seller@example.com")

    {:ok, view, _html} = live(conn_seller, "/marketplace/my?tab=selling")

    assert {:ok, _} = Credits.get_user_credits(buyer, nil)
    assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], start_price)

    html = render(view)
    assert html =~ "new bid"
  end

  test "winning tab shows outbid flash via PubSub", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("lv-win-seller")
    buyer_a = "lv-win-a"
    buyer_b = "lv-win-b"
    start_price = 42

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => start_price
             })

    assert {:ok, _} = Credits.get_user_credits(buyer_a, nil)
    assert {:ok, _} = Credits.get_user_credits(buyer_b, nil)
    assert {:ok, _} = Marketplace.place_bid(buyer_a, character.id, auction["id"], start_price)

    conn_a = AuthHelpers.session_conn(conn, buyer_a, email: "a@example.com")

    {:ok, view, _html} = live(conn_a, "/marketplace/my?tab=winning")
    assert {:ok, _} = Marketplace.place_bid(buyer_b, character.id, auction["id"], start_price + 1)

    html = render(view)
    assert html =~ "outbid"
  end

  test "signed-in user saves listing and sees it on saved tab", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("lv-save-seller")
    watcher = "lv-save-watcher"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 70
             })

    conn = AuthHelpers.session_conn(conn, watcher, email: "watch@example.com")

    path = "/marketplace/characters/#{character.id}/listings/#{auction["id"]}"
    {:ok, view, _html} = live(conn, path)

    view |> element("button.marketplace-save-btn") |> render_click()

    {:ok, _view, html} = live(conn, "/marketplace/my?tab=saved")
    assert html =~ "Saved listings"
    assert html =~ auction["title"] || html =~ character.name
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
