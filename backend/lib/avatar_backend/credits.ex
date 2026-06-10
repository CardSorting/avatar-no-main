defmodule AvatarBackend.Credits do
  @moduledoc """
  Credit operations facade. Headless single-user mode uses `LocalCredits`.
  """

  def get_user_credits(uid, token \\ nil), do: impl().get_user_credits(uid, token)

  def spend_credits(uid, token, cost, model, request_id \\ nil, action \\ nil) do
    impl().spend_credits(uid, token, cost, model, request_id, action)
  end

  def refund_credits(uid, token, amount), do: impl().refund_credits(uid, token, amount)

  defp impl, do: Application.get_env(:avatar_backend, :credits_impl, AvatarBackend.LocalCredits)
end
