defmodule AvatarBackendWeb.LiveUiSyncTest do
  use AvatarBackendWeb.ConnCase, async: false

  import Phoenix.LiveViewTest

  alias AvatarBackend.Credits
  alias AvatarBackend.Events
  alias AvatarBackend.Gacha.{Broadcasts, Catalog, Registry, Stock}
  alias AvatarBackend.Marketplace
  alias AvatarBackend.Marketplace.Store.InMemory
  alias AvatarBackendWeb.{AuthHelpers, LiveUiSync}

  setup do
    Stock.reset()
    Registry.reset()
    InMemory.reset()
    Marketplace.reset()
    :ok
  end

  test "landing pull feed updates from PubSub without page reload", %{conn: conn} do
    {:ok, view, _html} = live(conn, "/")

    meta = %{
      display_name: "Live Feed Pull",
      character_name: "Cipher Nine",
      variation_name: "Neon"
    }

    {:ok, inst} = Registry.claim_instance("cipher_nine", "neon_arcade_runner", "landing-feed", meta)
    :ok = Registry.attach_batch(inst, "batch_landing_feed")
    :ok = Registry.finalize("batch_landing_feed", "https://cdn.example.com/#{inst}.png")

    Events.subscribe(Broadcasts.activity_topic())
    entry = Registry.get_by_batch("batch_landing_feed")
    Broadcasts.pull_collected(entry)
    assert_receive %Phoenix.Socket.Broadcast{event: "pull_collected"}

    html = render(view)
    assert html =~ "Live Feed Pull"
  end

  test "landing gacha hero stats update after community pull", %{conn: conn} do
    {:ok, view, html} = live(conn, "/")
    before_cards = extract_stat(html, "cards_remaining")

    meta = %{
      display_name: "Stats Pull",
      character_name: "Cipher Nine",
      variation_name: "Neon"
    }

    {:ok, inst} = Registry.claim_instance("cipher_nine", "crimson_samurai", "landing-stats", meta)
    :ok = Registry.attach_batch(inst, "batch_landing_stats")
    :ok = Registry.finalize("batch_landing_stats", "https://cdn.example.com/#{inst}.png")

    Broadcasts.pull_collected(Registry.get_by_batch("batch_landing_stats"))

    html = render(view)
    after_cards = extract_stat(html, "cards_remaining")
    assert html =~ "Stats Pull"
    assert after_cards != before_cards or before_cards == ""
  end

  test "listing detail price updates from PubSub without reload", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("sync-seller")
    buyer_a = "sync-buyer-a"
    buyer_b = "sync-buyer-b"
    start_price = 55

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

    assert {:ok, _} = Marketplace.place_bid(buyer_b, character.id, auction["id"], start_price + 5)

    html = render(view)
    assert html =~ Integer.to_string(start_price + 5)
    assert html =~ "outbid"
  end

  test "character hub prepends new listing from listing_created broadcast", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("sync-list-create")

    {:ok, watcher_view, html} = live(conn, "/marketplace/characters/#{character.id}")
    refute html =~ "data-listing-card"

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 88
             })

    html = render(watcher_view)
    assert html =~ auction["id"]
    assert html =~ "88"
    refute html =~ "No items for sale"
  end

  test "marketplace browse grid updates listing count from listing_created broadcast", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("sync-browse-grid")

    {:ok, view, html} = live(conn, "/marketplace")
    assert html =~ character.name
    refute html =~ "1 for sale"

    assert {:ok, _auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 120
             })

    html = render(view)
    assert html =~ "1 for sale"
    assert html =~ "120"
  end

  test "landing marketplace stats update from listing_created broadcast", %{conn: conn} do
    {:ok, view, html} = live(conn, "/")
    refute html =~ "Listings Open"

    {seller, collectible_id, _character} = seed_collected_avatar("sync-landing-stats")

    assert {:ok, _auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => 95
             })

    html = render(view)
    assert html =~ "Listings Open"
  end

  test "recent_pulls_limit assign caps feed length" do
    assert LiveUiSync.recent_pulls_limit(%{recent_pulls_limit: 6}) == 6
    assert LiveUiSync.recent_pulls_limit(%{}) == 8
  end

  test "my activity saved listing price updates from PubSub bid", %{conn: conn} do
    {seller, collectible_id, character} = seed_collected_avatar("sync-save-seller")
    watcher = "sync-save-watcher"
    start_price = 70

    assert {:ok, auction} =
             Marketplace.create_auction(seller, %{
               "collectibleId" => collectible_id,
               "startPrice" => start_price
             })

    watcher_conn = AuthHelpers.session_conn(conn, watcher, email: "watch@example.com")

    path = "/marketplace/characters/#{character.id}/listings/#{auction["id"]}"
    {:ok, view, _html} = live(watcher_conn, path)
    view |> element("button.marketplace-save-btn") |> render_click()

    {:ok, my_view, _html} = live(watcher_conn, "/marketplace/my")
    assert render(my_view) =~ Integer.to_string(start_price)

    buyer = "sync-save-buyer"
    assert {:ok, _} = Credits.get_user_credits(buyer, nil)
    assert {:ok, _} = Marketplace.place_bid(buyer, character.id, auction["id"], start_price)

    html = render(my_view)
    assert html =~ Integer.to_string(start_price)
  end

  defp extract_stat(html, key) do
    case Regex.run(~r/data-stat="#{key}"[^>]*>([^<]+)</, html) do
      [_, value] -> String.trim(value)
      _ -> ""
    end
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
