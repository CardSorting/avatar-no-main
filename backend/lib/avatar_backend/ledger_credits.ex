defmodule AvatarBackend.LedgerCredits do
  @moduledoc """
  Credit operations backed by the cryptographic ledger.

  User balances are liability accounts in the journal. Spending moves credits to
  the system revenue account; refunds reverse that flow. Initial grants are
  recorded once per user from the issuance pool.
  """
  require Logger

  alias AvatarBackend.Ledger
  alias AvatarBackend.Ledger.{Accounts, Policy, UserSync}

  @default_credits 1_000_000
  @default_limit 1_000_000

  def get_user_credits(uid, _token) when is_binary(uid) do
    with :ok <- ensure_account(uid) do
      account = Accounts.user(uid)
      balance = Ledger.balance(account)
      limit = resolved_credit_limit(uid)

      {:ok,
       %{
         credits_remaining: balance,
         credits_limit: limit,
         tier: resolved_tier(uid),
         batch_limits: nil,
         update_time: latest_update_time(account)
       }}
    else
      {:error, reason} -> {:error, reason}
    end
  end

  def spend_credits(uid, _token, cost, _model, _request_id, _action)
      when is_binary(uid) and is_integer(cost) and cost < 0 do
    {:error, :invalid_amount}
  end

  def spend_credits(uid, _token, 0, _model, _request_id, _action) when is_binary(uid) do
    with :ok <- ensure_account(uid) do
      account = Accounts.user(uid)
      previous = Ledger.balance(account)

      {:ok,
       %{
         credits_remaining: previous,
         previous_credits: previous,
         tier: resolved_tier(uid)
       }}
    end
  end

  def spend_credits(uid, _token, cost, model, request_id, action)
      when is_binary(uid) and is_integer(cost) and cost > 0 do
    with :ok <- ensure_account(uid),
         :ok <- require_spend_request_id(request_id) do
      account = Accounts.user(uid)
      tx_id = spend_tx_id(request_id, uid, cost, model, action)

      postings = [
        %{account: account, amount: -cost},
        %{account: Accounts.revenue(), amount: cost}
      ]

      metadata = %{
        uid: uid,
        model: model,
        action: action,
        request_id: request_id,
        cost: cost
      }

      case Ledger.record(tx_id, "spend", postings, metadata) do
        {:ok, entry} ->
          if Policy.spend_matches_entry?(entry, uid, cost, request_id) do
            remaining = Ledger.balance(account)
            mirror_user_balance(uid, remaining)

            {:ok,
             %{
               credits_remaining: remaining,
               previous_credits: remaining + cost,
               tier: resolved_tier(uid)
             }}
          else
            {:error, :duplicate_request}
          end

        {:error, reason} ->
          {:error, map_ledger_error(reason)}
      end
    end
  end

  def refund_credits(uid, token, amount, request_id \\ nil)

  def refund_credits(uid, _token, amount, _request_id)
      when is_binary(uid) and is_integer(amount) and amount < 0 do
    {:error, :invalid_amount}
  end

  def refund_credits(uid, _token, amount, request_id)
      when is_binary(uid) and is_integer(amount) and amount > 0 do
    with :ok <- ensure_account(uid) do
      account = Accounts.user(uid)
      current = Ledger.balance(account)
      limit = resolved_credit_limit(uid)
      refundable = min(limit - current, amount)

      if refundable <= 0 do
        {:ok, current}
      else
        tx_id = refund_tx_id(request_id, uid, refundable)

        postings = [
          %{account: Accounts.revenue(), amount: -refundable},
          %{account: account, amount: refundable}
        ]

        metadata = %{
          uid: uid,
          amount: refundable,
          request_id: request_id,
          credits_limit: limit
        }

        case Ledger.record(tx_id, "refund", postings, metadata) do
          {:ok, _entry} ->
            balance = Ledger.balance(account)
            mirror_user_balance(uid, balance)
            {:ok, balance}

          {:error, reason} ->
            {:error, map_ledger_error(reason)}
        end
      end
    end
  end

  def refund_credits(_uid, _token, _amount, _request_id), do: {:ok, :noop}

  defp ensure_account(uid) do
    account = Accounts.user(uid)
    tx_id = grant_tx_id(uid)

    case Ledger.get_entry(tx_id) do
      %{} ->
        :ok

      nil ->
        {grant_amount, limit, tier} = initial_grant_for(uid)

        if grant_amount <= 0 do
          {:error, :invalid_amount}
        else
          postings = [
            %{account: Accounts.issuance(), amount: -grant_amount},
            %{account: account, amount: grant_amount}
          ]

          metadata = %{uid: uid, tier: tier, credits_limit: limit}

          case Ledger.record(tx_id, "grant", postings, metadata) do
            {:ok, _entry} ->
              mirror_user_balance(uid, grant_amount, tier: tier, credits_limit: limit)
              :ok

            {:error, reason} ->
              {:error, map_ledger_error(reason)}
          end
        end
    end
  end

  defp require_spend_request_id(request_id) do
    if Policy.request_id_required?() and (not is_binary(request_id) or String.trim(request_id) == "") do
      {:error, :missing_request_id}
    else
      :ok
    end
  end

  defp spend_tx_id(request_id, _uid, _cost, _model, _action)
       when is_binary(request_id) and request_id != "" do
    "spend:#{request_id}"
  end

  defp spend_tx_id(_request_id, uid, cost, model, action) do
    fingerprint =
      :crypto.hash(:sha256, Jason.encode!(%{uid: uid, cost: cost, model: model, action: action}))
      |> Base.encode16(case: :lower)

    "spend:#{fingerprint}:#{System.unique_integer([:positive, :monotonic])}"
  end

  defp refund_tx_id(request_id, _uid, _amount)
       when is_binary(request_id) and request_id != "" do
    "refund:#{request_id}"
  end

  defp refund_tx_id(_request_id, uid, amount) do
    fingerprint =
      :crypto.hash(:sha256, Jason.encode!(%{uid: uid, amount: amount}))
      |> Base.encode16(case: :lower)

    "refund:#{fingerprint}:#{System.unique_integer([:positive, :monotonic])}"
  end

  defp grant_tx_id(uid), do: "grant:#{uid}"

  defp initial_grant_for(uid) do
    case UserSync.subscription_for(uid) do
      {:ok, %{credits_remaining: credits, credits_limit: limit, tier: tier}}
      when is_integer(credits) and credits > 0 ->
        {credits, limit || credit_limit(), tier || subscription_tier()}

      {:ok, %{credits_limit: limit, tier: tier}} when is_integer(limit) and limit > 0 ->
        {min(limit, initial_grant_amount()), limit, tier || subscription_tier()}

      _ ->
        {initial_grant_amount(), credit_limit(), subscription_tier()}
    end
  end

  defp initial_grant_amount do
    Application.get_env(:avatar_backend, :initial_credits, @default_credits)
  end

  defp credit_limit do
    Application.get_env(:avatar_backend, :credits_limit, @default_limit)
  end

  defp resolved_credit_limit(uid) do
    case UserSync.subscription_for(uid) do
      {:ok, %{credits_limit: limit}} when is_integer(limit) -> limit
      _ -> credit_limit()
    end
  end

  defp resolved_tier(uid) do
    case UserSync.subscription_for(uid) do
      {:ok, %{tier: tier}} when is_binary(tier) -> tier
      _ -> subscription_tier()
    end
  end

  defp subscription_tier do
    Application.get_env(:avatar_backend, :subscription_tier, "studio")
  end

  defp mirror_user_balance(uid, balance, opts \\ []) do
    case UserSync.sync_user_balance(
           uid,
           balance,
           Keyword.merge(
             [tier: resolved_tier(uid), credits_limit: resolved_credit_limit(uid)],
             opts
           )
         ) do
      :ok ->
        :ok

      {:error, reason} ->
        Logger.error("Ledger profile mirror failed for #{uid}: #{inspect(reason)}")
        :ok
    end
  end

  defp latest_update_time(account) do
    account
    |> then(&Ledger.list_entries(account: &1, limit: 1))
    |> List.last()
    |> case do
      %{timestamp: timestamp} -> timestamp
      _ -> nil
    end
  end

  defp map_ledger_error(:duplicate_tx_id), do: :duplicate_request
  defp map_ledger_error(:insufficient_credits), do: :insufficient_credits
  defp map_ledger_error(:invalid_amount), do: :invalid_amount
  defp map_ledger_error(:credit_limit_exceeded), do: :credit_limit_exceeded
  defp map_ledger_error(:missing_request_id), do: :missing_request_id
  defp map_ledger_error(_reason), do: :credits_unavailable
end
