defmodule AvatarBackendWeb.ForgeLiveTest do
  use AvatarBackendWeb.ConnCase, async: false

  import Phoenix.LiveViewTest

  alias AvatarBackend.Events
  alias AvatarBackend.Gacha.{Broadcasts, Catalog, Registry}
  alias AvatarBackend.Gacha.Stock
  alias AvatarBackendWeb.AuthHelpers

  setup do
    Stock.reset()
    Registry.reset()
    :ok
  end

  test "collection page paginates large inventories", %{conn: conn} do
    uid = "forge-collection-pages"
    conn = AuthHelpers.session_conn(conn, uid, email: "test@example.com")
    seed_collected_avatars(uid, 13)

    {:ok, _view, html} = live(conn, "/forge/collection?page=2")

    assert html =~ "Page 2 of"
    assert html =~ ~s(<ul class="pagination-list">)
    assert html =~ ~s(<link rel="canonical" href="/forge/collection?page=2")
  end

  test "redundant collection ?page=1 redirects to canonical path", %{conn: conn} do
    uid = "forge-collection-page-one"
    conn = AuthHelpers.session_conn(conn, uid, email: "test@example.com")
    seed_collected_avatar(uid)

    assert {:error, {:live_redirect, %{to: "/forge/collection"}}} =
             live(conn, "/forge/collection?page=1")
  end

  test "out-of-range collection page redirects to canonical path", %{conn: conn} do
    uid = "forge-collection-redirect"
    conn = AuthHelpers.session_conn(conn, uid, email: "test@example.com")
    seed_collected_avatar(uid)

    assert {:error, {:live_redirect, %{to: "/forge/collection"}}} =
             live(conn, "/forge/collection?page=9999")
  end

  test "collection page shows inventory summary and marketplace shortcuts", %{conn: conn} do
    uid = "forge-collection"
    conn = AuthHelpers.session_conn(conn, uid, email: "test@example.com")
    seed_collected_avatar(uid)

    {:ok, _view, html} = live(conn, "/forge/collection")

    assert html =~ "My avatars"
    assert html =~ "Sell an avatar"
    assert html =~ "Purchases"
    assert html =~ "for sale" or html =~ "avatar" or html =~ "Yours"
  end

  test "collection refreshes when owner's pull finishes generating", %{conn: conn} do
    uid = "forge-live-gen"
    conn = AuthHelpers.session_conn(conn, uid, email: "test@example.com")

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

  defp seed_collected_avatars(uid, count) do
    {:ok, index} = Catalog.load_index()

    slots =
      index.characters
      |> Enum.flat_map(fn character ->
        Enum.map(character.variations, fn variation -> {character, variation} end)
      end)
      |> Enum.take(count)

    Enum.each(Enum.with_index(slots, 1), fn {{character, variation}, index} ->
      batch_id = "batch_#{uid}_#{index}"

      {:ok, collectible_id} =
        Registry.claim_instance(character.id, variation.id, uid, %{
          display_name: "#{character.name} — #{variation.name}",
          character_name: character.name,
          variation_name: variation.name
        })

      :ok = Registry.attach_batch(collectible_id, batch_id)
      :ok = Registry.finalize(batch_id, "https://cdn.example.com/#{collectible_id}.png")
    end)
  end

  defp seed_collected_avatar(uid, batch_id \\ nil) do
    {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    variation = hd(character.variations)
    batch_id = batch_id || "batch_#{uid}"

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

  test "forge index renders open packs UI with pagination and pack cost", %{conn: conn} do
    conn = AuthHelpers.session_conn(conn, "forge-index", email: "test@example.com")

    {:ok, _view, html} = live(conn, "/forge")

    assert html =~ "Open a pack"
    assert html =~ "Pack price"
    assert html =~ "Ready to open"
    assert html =~ "10 credits"
    assert html =~ "You will spend"
    assert html =~ "credits left after"
    assert html =~ ~s(id="forge-open-pack-btn")
    assert html =~ ~s(<ul class="pagination-list">)
    assert html =~ "Showing 1–6 of"
    assert html =~ "New here?"
    assert html =~ "Common questions"
    assert html =~ ~s(aria-label="Breadcrumb")
    assert html =~ ~s(aria-label="Forge quick navigation")
    refute html =~ "Internal Server Error"
    refute html =~ "Featured collections"
  end

  test "forge pack open shows confirmation step before charging credits", %{conn: conn} do
    conn = AuthHelpers.session_conn(conn, "forge-confirm", email: "test@example.com")

    {:ok, view, _html} = live(conn, "/forge")

    refute has_element?(view, "#forge-confirm-pack-btn")

    view |> element("#forge-open-pack-btn") |> render_click()

    html = render(view)
    assert html =~ "Confirm your pack"
    assert html =~ ~s(id="forge-confirm-pack-btn")
    assert html =~ "Confirm ·"

    view |> element("button", "Cancel") |> render_click()

    refute has_element?(view, "#forge-confirm-pack-btn")
  end

  test "forge cases tab paginates filtered collections", %{conn: conn} do
    conn = AuthHelpers.session_conn(conn, "forge-cases-pages", email: "test@example.com")

    {:ok, _view, html} = live(conn, "/forge/cases?page=2")

    assert html =~ "Page 2 of"
    assert html =~ "In stock ("
    assert html =~ ~s(<link rel="canonical" href="/forge/cases?page=2")
  end

  test "credits page lists bundles with pack equivalents", %{conn: conn} do
    uid = "forge-credits"
    conn = AuthHelpers.session_conn(conn, uid, email: "test@example.com")

    {:ok, _view, html} = live(conn, "/forge/credits")

    assert html =~ "Get credits"
    assert html =~ "10 credits per pack"
    assert html =~ "10K Credit Top-Off"
    assert html =~ "Checkout unavailable"
  end

  test "credits page shows purchase confirmation flash", %{conn: conn} do
    uid = "forge-credits-flash"
    conn = AuthHelpers.session_conn(conn, uid, email: "test@example.com")

    {:ok, _view, html} = live(conn, "/forge/credits?credits=purchased")

    assert html =~ "Payment received"
  end
end
