defmodule AvatarBackend.Ledger.Accounts do
  @moduledoc """
  Account naming for the double-entry credit ledger.

  User wallets are liability accounts (`user:{uid}`). System accounts track
  issuance and consumed credits.
  """

  @issuance "sys:issuance"
  @revenue "sys:revenue"

  def issuance, do: @issuance
  def revenue, do: @revenue

  def user(uid) when is_binary(uid) and uid != "", do: "user:#{uid}"

  def user?("user:" <> uid) when byte_size(uid) > 0, do: true
  def user?(_), do: false

  def system?(@issuance), do: true
  def system?(@revenue), do: true
  def system?(_), do: false

  def valid?(account) when is_binary(account) do
    user?(account) or system?(account)
  end

  def valid?(_), do: false
end
