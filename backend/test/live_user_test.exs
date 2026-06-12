defmodule AvatarBackendWeb.LiveUserTest do
  use AvatarBackendWeb.ConnCase, async: true

  import Phoenix.LiveViewTest

  test "stale session does not appear signed in on public pages" do
    stale_at = System.system_time(:second) - 7200

    conn =
      build_conn()
      |> init_test_session(%{
        "firebase_uid" => "stale-user",
        "user_email" => "stale@example.com",
        "authenticated_at" => stale_at
      })

    {:ok, _view, html} = live(conn, "/")

    refute html =~ "stale@example.com"
    assert html =~ "Log In"
  end

  test "fresh session shows user on public pages" do
    now = System.system_time(:second)

    conn =
      build_conn()
      |> init_test_session(%{
        "firebase_uid" => "fresh-user",
        "user_email" => "fresh@example.com",
        "authenticated_at" => now
      })

    {:ok, _view, html} = live(conn, "/")

    assert html =~ "fresh@example.com"
    assert html =~ "Open Forge"
  end

  test "guest home header preserves return path for sign-in" do
    {:ok, _view, html} = live(build_conn(), "/")

    assert html =~ ~s(href="/login?return_to=#{URI.encode_www_form("/")}")
  end

  test "stale session redirects to login from protected forge routes" do
    stale_at = System.system_time(:second) - 7200

    conn =
      build_conn()
      |> init_test_session(%{
        "firebase_uid" => "stale-forge-user",
        "user_email" => "stale@example.com",
        "authenticated_at" => stale_at
      })

    assert {:error, {:redirect, %{to: "/login", flash: flash}}} = live(conn, "/forge")

    assert flash["info"] =~ "Your session expired. Sign in again with Google."
  end

  test "unauthenticated forge access redirects to login with return_to" do
    conn = build_conn()

    assert {:error, {:redirect, %{to: to, flash: flash}}} =
             live(conn, "/forge/credits?credits=purchased")

    assert to =~ "return_to="
    assert to =~ URI.encode_www_form("/forge/credits?credits=purchased")
    assert flash["info"] =~ "Sign in with Google to continue."
  end

  test "unauthenticated batch access redirects to login with return_to" do
    conn = build_conn()
    batch_path = "/batches/batch_live_redirect_test"

    assert {:error, {:redirect, %{to: to}}} = live(conn, batch_path)

    assert to =~ "return_to="
    assert to =~ URI.encode_www_form(batch_path)
  end
end
