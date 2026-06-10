defmodule AvatarBackend.Ledger.UserSync do
  @moduledoc """
  Mirrors ledger balances into Firebase/Firestore user-facing documents.
  """
  require Logger

  alias AvatarBackend.Ledger.Accounts

  def sync_user_balance(uid, balance, opts \\ []) when is_binary(uid) and is_integer(balance) do
    account = Accounts.user(uid)
    tier = Keyword.get(opts, :tier)
    credits_limit = Keyword.get(opts, :credits_limit)

    if firestore_store?() do
      store = AvatarBackend.Ledger.Store.Firestore

      with :ok <- store.upsert_account(account, balance, uid: uid, tier: tier, credits_limit: credits_limit),
           :ok <- store.sync_user_subscription(uid, balance) do
        :ok
      else
        {:error, reason} = error ->
          Logger.error("Ledger Firebase sync failed for #{uid}: #{inspect(reason)}")
          error
      end
    else
      :ok
    end
  end

  def subscription_for(uid) when is_binary(uid) do
    if firestore_store?() do
      AvatarBackend.Ledger.Store.Firestore.get_user_subscription(uid)
    else
      :error
    end
  end

  defp firestore_store?() do
    AvatarBackend.Ledger.Store.impl() == AvatarBackend.Ledger.Store.Firestore and
      firebase_configured?()
  end

  defp firebase_configured?() do
    case AvatarBackend.FirebaseAdmin.get_access_token() do
      {:ok, _} -> true
      _ -> false
    end
  end
end
