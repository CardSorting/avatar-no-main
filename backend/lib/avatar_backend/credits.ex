defmodule AvatarBackend.Credits do
  @moduledoc """
  Credit operations facade. Defaults to the cryptographic `LedgerCredits` backend.
  """

  def get_user_credits(uid, token \\ nil), do: impl().get_user_credits(uid, token)

  def spend_credits(uid, token, cost, model, request_id \\ nil, action \\ nil) do
    impl().spend_credits(uid, token, cost, model, request_id, action)
  end

  def refund_credits(uid, token, amount, request_id \\ nil),
    do: impl().refund_credits(uid, token, amount, request_id)

  def purchase_credits(uid, amount, purchase_id, opts \\ []),
    do: impl().purchase_credits(uid, amount, purchase_id, opts)

  defp impl, do: Application.get_env(:avatar_backend, :credits_impl, AvatarBackend.LedgerCredits)
end
