defmodule AvatarBackend.Ledger.Policy do
  @moduledoc """
  Enforces non-negative user balances, positive transaction amounts, and spend/refund
  invariants before entries are persisted.
  """
  alias AvatarBackend.Ledger.Accounts

  @spend_types ~w(spend)
  @credit_types ~w(grant purchase refund)

  def validate_append(state, entry) do
    with :ok <- validate_amounts(entry),
         :ok <- validate_user_balances(state, entry),
         :ok <- validate_type_rules(state, entry) do
      :ok
    end
  end

  def spend_matches_entry?(entry, uid, cost, request_id) do
    metadata = entry.metadata

    entry_uid = metadata_value(metadata, :uid)
    entry_cost = metadata_value(metadata, :cost)
    entry_request_id = metadata_value(metadata, :request_id)

    entry_uid == uid and entry_cost == cost and
      (not request_id_required?() or entry_request_id == request_id)
  end

  def request_id_required? do
    Application.get_env(:avatar_backend, :require_spend_request_id, false)
  end

  defp validate_amounts(%{postings: postings, type: type}) do
    cond do
      not Enum.all?(postings, &positive_magnitude?/1) ->
        {:error, :invalid_amount}

      type in @spend_types and not valid_spend_postings?(postings) ->
        {:error, :invalid_amount}

      type in @credit_types and not valid_credit_postings?(postings) ->
        {:error, :invalid_amount}

      true ->
        :ok
    end
  end

  defp positive_magnitude?(%{amount: amount}) when is_integer(amount) and amount != 0, do: true
  defp positive_magnitude?(_), do: false

  defp valid_spend_postings?(postings) do
    Enum.any?(postings, fn %{account: account, amount: amount} ->
      Accounts.user?(account) and amount < 0
    end) and
      Enum.all?(postings, fn %{amount: amount} -> amount != 0 end)
  end

  defp valid_credit_postings?(postings) do
    Enum.any?(postings, fn %{account: account, amount: amount} ->
      Accounts.user?(account) and amount > 0
    end)
  end

  defp validate_user_balances(state, entry) do
    projected = project_balances(state.balances, entry.postings)

    case Enum.find(projected, fn {account, balance} ->
           Accounts.user?(account) and balance < 0
         end) do
      {_account, _balance} -> {:error, :insufficient_credits}
      nil -> :ok
    end
  end

  defp validate_type_rules(state, %{type: type} = entry) when type in ["refund", "purchase"] do
    case credit_addition_exceeds_limit?(state, entry) do
      true -> {:error, :credit_limit_exceeded}
      false -> :ok
    end
  end

  defp validate_type_rules(_state, _entry), do: :ok

  defp credit_addition_exceeds_limit?(state, entry) do
    uid = metadata_value(entry.metadata, :uid)
    limit = metadata_value(entry.metadata, :credits_limit)

    if is_binary(uid) and is_integer(limit) do
      account = Accounts.user(uid)

      case Enum.find(entry.postings, &(&1.account == account)) do
        %{amount: amount} when is_integer(amount) ->
          Map.get(state.balances, account, 0) + amount > limit

        _ ->
          false
      end
    else
      false
    end
  end

  defp project_balances(balances, postings) do
    Enum.reduce(postings, balances, fn %{account: account, amount: amount}, acc ->
      Map.update(acc, account, amount, &(&1 + amount))
    end)
  end

  defp metadata_value(metadata, key) when is_map(metadata) do
    Map.get(metadata, key) || Map.get(metadata, Atom.to_string(key))
  end

  defp metadata_value(_, _), do: nil
end
