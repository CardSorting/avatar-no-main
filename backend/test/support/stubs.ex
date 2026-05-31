defmodule AvatarBackend.Test.StubTokenVerifier do
  @moduledoc """
  Deterministic Firebase token verifier for tests (no network). A token of the
  form "valid:<uid>" verifies to that uid; anything else is rejected.
  """
  def verify_token("valid:" <> uid) when byte_size(uid) > 0, do: {:ok, %{"sub" => uid}}
  def verify_token(_token), do: {:error, :invalid_token}
end

defmodule AvatarBackend.Test.StubAuthz do
  @moduledoc """
  Deterministic channel-join authorization for tests (no Firestore). Resource ids
  beginning with "allow-" are authorized; everything else is denied.
  """
  @behaviour AvatarBackend.Authz

  @impl true
  def can_join?(_kind, "allow-" <> _rest, _assigns), do: true
  def can_join?(_kind, _id, _assigns), do: false
end
