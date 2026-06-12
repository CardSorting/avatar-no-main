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
    assert AuthReturnTo.sanitize("/forge/credits?credits=purchased") == "/forge/credits?credits=purchased"
    assert AuthReturnTo.sanitize("/collections/stock/available/page/2") ==
             "/collections/stock/available/page/2"
    assert AuthReturnTo.sanitize("/batches/batch_abc123") == "/batches/batch_abc123"
    assert AuthReturnTo.sanitize("/") == "/"
    assert AuthReturnTo.sanitize("/legal/privacy") == "/legal/privacy"
  end

  test "login_path/1 preserves query strings for post-checkout return" do
    assert AuthReturnTo.login_path("/forge/credits?credits=purchased") ==
             "/login?" <>
               URI.encode_query(%{"return_to" => "/forge/credits?credits=purchased"})
  end

  test "login_path/1 adds return_to for protected destinations" do
    assert AuthReturnTo.login_path("/forge/collection") ==
             "/login?" <> URI.encode_query(%{"return_to" => "/forge/collection"})

    assert AuthReturnTo.login_path("/forge") == "/login"
  end

  test "sign_in_href/1 builds contextual login links" do
    assert AuthReturnTo.sign_in_href("/marketplace/sell") ==
             "/login?" <> URI.encode_query(%{"return_to" => "/marketplace/sell"})

    assert AuthReturnTo.sign_in_href("/collections/stock/available/page/2") ==
             "/login?" <>
               URI.encode_query(%{"return_to" => "/collections/stock/available/page/2"})
  end
end
