defmodule AvatarBackendWeb.BatchLiveTest do
  use AvatarBackendWeb.ConnCase, async: false

  import Phoenix.LiveViewTest

  alias AvatarBackend.Batches
  alias AvatarBackend.Gacha.Pulls
  alias AvatarBackendWeb.AuthHelpers

  test "unauthenticated batch access redirects to login with return_to", %{conn: conn} do
    {:ok, batch} = Batches.create_batch("batch-owner", [%{"prompt" => "test avatar"}])
    batch_path = "/batches/#{batch.id}"

    assert {:error, {:redirect, %{to: to}}} = live(conn, batch_path)

    assert to =~ "return_to="
    assert to =~ URI.encode_www_form(batch_path)
  end

  test "authenticated owner can view batch progress", %{conn: conn} do
    uid = "batch-live-owner"
    {:ok, batch} = Batches.create_batch(uid, [%{"prompt" => "test avatar"}])

    conn = AuthHelpers.session_conn(conn, uid, email: "owner@example.com")

    {:ok, _view, html} = live(conn, "/batches/#{batch.id}")

    assert html =~ batch.id
    assert html =~ "batch-page"
    assert html =~ ~s(aria-label="Breadcrumb")
    assert html =~ "Back to Forge"
  end

  test "forge batch page shows receipt and breadcrumbs when pull metadata exists", %{conn: conn} do
    uid = "batch-live-pull"
    {:ok, batch} = Batches.create_batch(uid, [%{"prompt" => "test avatar"}])

    :ok =
      Pulls.put(batch.id, %{
        pull_id: "pull-test-1",
        user_id: uid,
        cost: 10,
        collectible_id: "collectible-1",
        character: %{id: "cipher_nine", name: "Cipher Nine"},
        variation: %{id: "neon", name: "Neon Arcade Runner"},
        display_name: "Cipher Nine — Neon Arcade Runner"
      })

    conn = AuthHelpers.session_conn(conn, uid, email: "owner@example.com")

    {:ok, _view, html} = live(conn, "/batches/#{batch.id}")

    assert html =~ "Cipher Nine — Neon Arcade Runner"
    assert html =~ "10 credits spent on this pack"
    assert html =~ "Back to Forge"
    assert html =~ "Common questions"
  end
end
