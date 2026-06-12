defmodule AvatarBackend.LocalCredits do
  @moduledoc """
  In-memory credit ledger for single-user headless mode. No Firestore required.
  """
  use GenServer

  @default_credits 1_000_000
  @default_limit 1_000_000

  def start_link(_opts) do
    GenServer.start_link(__MODULE__, %{}, name: __MODULE__)
  end

  def get_user_credits(uid, _token) when is_binary(uid) do
    GenServer.call(__MODULE__, {:get, uid})
  end

  def spend_credits(uid, _token, cost, _model, _request_id, _action)
      when is_binary(uid) and is_integer(cost) and cost >= 0 do
    GenServer.call(__MODULE__, {:spend, uid, cost})
  end

  def refund_credits(uid, token, amount, request_id \\ nil)

  def refund_credits(uid, _token, amount, _request_id)
      when is_binary(uid) and is_integer(amount) and amount > 0 do
    GenServer.call(__MODULE__, {:refund, uid, amount})
  end

  def refund_credits(_uid, _token, _amount, _request_id), do: {:ok, :noop}

  def purchase_credits(uid, amount, _purchase_id, _opts)
      when is_binary(uid) and is_integer(amount) and amount <= 0 do
    {:error, :invalid_amount}
  end

  def purchase_credits(uid, amount, _purchase_id, _opts)
      when is_binary(uid) and is_integer(amount) and amount > 0 do
    GenServer.call(__MODULE__, {:purchase, uid, amount})
  end

  @impl true
  def init(_) do
    {:ok, %{}}
  end

  @impl true
  def handle_call({:get, uid}, _from, state) do
    user = ensure_user(state, uid)
    {:reply, {:ok, Map.put(user, :update_time, nil)}, state}
  end

  @impl true
  def handle_call({:spend, uid, cost}, _from, state) do
    user = ensure_user(state, uid)
    credits = user.credits_remaining

    if credits < cost do
      {:reply, {:error, :insufficient_credits}, state}
    else
      remaining = credits - cost
      updated_user = %{user | credits_remaining: remaining}
      {:reply, {:ok, %{credits_remaining: remaining, previous_credits: credits, tier: user.tier}},
       Map.put(state, uid, updated_user)}
    end
  end

  @impl true
  def handle_call({:refund, uid, amount}, _from, state) do
    user = ensure_user(state, uid)
    refunded = min(user.credits_limit, user.credits_remaining + amount)
    updated_user = %{user | credits_remaining: refunded}
    {:reply, {:ok, refunded}, Map.put(state, uid, updated_user)}
  end

  @impl true
  def handle_call({:purchase, uid, amount}, _from, state) do
    user = ensure_user(state, uid)
    purchasable = min(user.credits_limit - user.credits_remaining, amount)

    if purchasable <= 0 do
      {:reply, {:error, :credit_limit_reached}, state}
    else
      balance = user.credits_remaining + purchasable
      updated_user = %{user | credits_remaining: balance}

      {:reply,
       {:ok,
        %{
          credits_added: purchasable,
          credits_remaining: balance,
          credits_limit: user.credits_limit,
          tier: user.tier
        }}, Map.put(state, uid, updated_user)}
    end
  end

  defp ensure_user(state, uid) do
    Map.get(state, uid) || default_user_state()
  end

  defp default_user_state do
    tier = Application.get_env(:avatar_backend, :subscription_tier, "studio")

    %{
      credits_remaining: @default_credits,
      credits_limit: @default_limit,
      tier: tier,
      batch_limits: nil
    }
  end
end
