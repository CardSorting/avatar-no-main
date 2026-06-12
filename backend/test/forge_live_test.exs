defmodule AvatarBackendWeb.ForgeLiveTest do
  use AvatarBackendWeb.ConnCase, async: false

  import Phoenix.LiveViewTest

  alias AvatarBackend.Events
  alias AvatarBackend.Gacha.{Broadcasts, Catalog, Registry}
  alias AvatarBackend.Gacha.Stock

  setup do
    Stock.reset()
    Registry.reset()
    :ok
  end

  test "collection page shows inventory summary and marketplace shortcuts", %{conn: conn} do
    uid = "forge-collection"
    conn = conn |> init_test_session(%{"firebase_uid" => uid, "user_email" => "test@example.com"})
    seed_collected_avatar(uid)

    {:ok, _view, html} = live(conn, "/forge/collection")

    assert html =~ "My avatars"
    assert html =~ "Sell an avatar"
    assert html =~ "Purchases"
    assert html =~ "for sale" or html =~ "avatar" or html =~ "Yours"
  end

  test "collection refreshes when owner's pull finishes generating", %{conn: conn} do
    uid = "forge-live-gen"
    conn = conn |> init_test_session(%{"firebase_uid" => uid, "user_email" => "test@example.com"})

    {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    variation = hd(character.variations)

    {:ok, inst} =
      Registry.claim_instance(character.id, variation.id, uid, %{
        display_name: "Live Pull",
        character_name: character.name,
        variation_name: variation.name
      })

    :ok = Registry.attach_batch(inst, "batch_forge_live")
    {:ok, view, html} = live(conn, "/forge/collection")
    assert html =~ "Generating" or html =~ "generating" or html =~ "View generation progress"

    Events.subscribe(Broadcasts.activity_topic())
    :ok = Registry.finalize("batch_forge_live", "https://cdn.example.com/#{inst}.png")
    entry = Registry.get_by_batch("batch_forge_live")
    Broadcasts.pull_collected(entry)

    assert_receive %Phoenix.Socket.Broadcast{event: "pull_collected"}

    html = render(view)
    assert html =~ "Sell on marketplace" or html =~ "Yours"
    refute html =~ "View generation progress"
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

    collectible_id
  end

  test "credits page lists bundles and balance", %{conn: conn} do
    uid = "forge-credits"
    conn = conn |> init_test_session(%{"firebase_uid" => uid, "user_email" => "test@example.com"})

    {:ok, _view, html} = live(conn, "/forge/credits")

    assert html =~ "Top up credits"
    assert html =~ "10K Credit Top-Off"
    assert html =~ "50K Credit Top-Off"
    assert html =~ "Checkout unavailable"
  end

  test "credits page shows purchase confirmation flash", %{conn: conn} do
    uid = "forge-credits-flash"
    conn = conn |> init_test_session(%{"firebase_uid" => uid, "user_email" => "test@example.com"})

    {:ok, _view, html} = live(conn, "/forge/credits?credits=purchased")

    assert html =~ "Payment received"
  end
end
