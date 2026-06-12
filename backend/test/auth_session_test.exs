defmodule AvatarBackendWeb.AuthSessionTest do
  use ExUnit.Case, async: true

  alias AvatarBackendWeb.AuthSession

  test "fresh?/1 accepts recent authenticated sessions" do
    now = System.system_time(:second)

    assert AuthSession.fresh?(%{"authenticated_at" => now})
    assert AuthSession.fresh?(%{authenticated_at: now})
  end

  test "fresh?/1 rejects expired sessions" do
    stale = System.system_time(:second) - 7200
    refute AuthSession.fresh?(%{"authenticated_at" => stale})
  end

  test "fresh?/1 allows legacy sessions only when configured" do
    previous = Application.get_env(:avatar_backend, :allow_legacy_auth_sessions)

    try do
      Application.put_env(:avatar_backend, :allow_legacy_auth_sessions, false)
      refute AuthSession.fresh?(%{"firebase_uid" => "legacy-user"})

      Application.put_env(:avatar_backend, :allow_legacy_auth_sessions, true)
      assert AuthSession.fresh?(%{"firebase_uid" => "legacy-user"})
    after
      Application.put_env(:avatar_backend, :allow_legacy_auth_sessions, previous)
    end
  end
end
