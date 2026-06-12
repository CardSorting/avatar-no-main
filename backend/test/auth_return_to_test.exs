defmodule AvatarBackendWeb.AuthReturnToTest do
  use ExUnit.Case, async: true

  alias AvatarBackendWeb.AuthReturnTo

  test "sanitize/1 defaults unsafe or missing values to /forge" do
    assert AuthReturnTo.sanitize(nil) == "/forge"
    assert AuthReturnTo.sanitize("") == "/forge"
    assert AuthReturnTo.sanitize("https://evil.test") == "/forge"
    assert AuthReturnTo.sanitize("//evil.test") == "/forge"
    assert AuthReturnTo.sanitize("/login") == "/forge"
    assert AuthReturnTo.sanitize("/auth/session") == "/forge"
    assert AuthReturnTo.sanitize("/api/marketplace") == "/forge"
  end

  test "sanitize/1 keeps safe in-app paths" do
    assert AuthReturnTo.sanitize("/forge/collection?page=2") == "/forge/collection?page=2"
    assert AuthReturnTo.sanitize("/marketplace/sell") == "/marketplace/sell"
  end

  test "login_path/1 adds return_to for protected destinations" do
    assert AuthReturnTo.login_path("/forge/collection") ==
             "/login?" <> URI.encode_query(%{"return_to" => "/forge/collection"})

    assert AuthReturnTo.login_path("/forge") == "/login"
  end
end
