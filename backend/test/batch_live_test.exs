defmodule AvatarBackendWeb.BatchLiveTest do
  use AvatarBackendWeb.ConnCase, async: false

  import Phoenix.LiveViewTest

  alias AvatarBackend.Batches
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
  end
end
