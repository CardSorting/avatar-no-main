defmodule AvatarBackend.CorsTest do
  use ExUnit.Case, async: false

  setup do
    original_origin = Application.get_env(:avatar_backend, :frontend_origin)
    original_require = Application.get_env(:avatar_backend, :require_browser_origin)

    on_exit(fn ->
      Application.put_env(:avatar_backend, :frontend_origin, original_origin)
      Application.put_env(:avatar_backend, :require_browser_origin, original_require)
    end)

    :ok
  end

  test "allows configured origin for POST requests" do
    Application.put_env(:avatar_backend, :frontend_origin, "http://localhost:3000")
    Application.put_env(:avatar_backend, :require_browser_origin, false)

    assert AvatarBackend.Cors.allowed?("POST", %{"origin" => "http://localhost:3000"})
    refute AvatarBackend.Cors.allowed?("POST", %{"origin" => "http://evil.example"})
  end

  test "allows wildcard configuration" do
    Application.put_env(:avatar_backend, :frontend_origin, "*")
    Application.put_env(:avatar_backend, :require_browser_origin, false)
    assert AvatarBackend.Cors.allowed?("POST", %{"origin" => "http://anything.example"})
  end

  test "requires origin header when browser origin enforcement is enabled" do
    Application.put_env(:avatar_backend, :frontend_origin, "https://app.example")
    Application.put_env(:avatar_backend, :require_browser_origin, true)

    refute AvatarBackend.Cors.allowed?("POST", %{})
    assert AvatarBackend.Cors.allowed?("POST", %{"origin" => "https://app.example"})
  end
end
