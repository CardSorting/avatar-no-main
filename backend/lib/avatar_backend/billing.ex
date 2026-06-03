defmodule AvatarBackend.Billing do
  @moduledoc """
  Stripe Checkout creation and webhook fulfillment for subscription upgrades.
  """
  require Logger

  use GenServer

  @plans %{
    "creator" => %{
      plan_name: "Premium Creator",
      credits_limit: 250,
      price_monthly: 19,
      price_env: :stripe_price_creator,
      batch_limits: %{
        max_jobs_per_batch: 100,
        max_collection_tiers: 10,
        max_edits_per_tier: 60
      }
    },
    "studio" => %{
      plan_name: "Pro Studio",
      credits_limit: 1200,
      price_monthly: 49,
      price_env: :stripe_price_studio,
      batch_limits: %{
        max_jobs_per_batch: 150,
        max_collection_tiers: 12,
        max_edits_per_tier: 75
      }
    }
  }

  @doc "Returns configured batch orchestration overrides for a paid plan tier."
  def batch_limits_for_tier(tier) when is_binary(tier) do
    @plans
    |> Map.get(tier, %{})
    |> Map.get(:batch_limits)
  end

  def batch_limits_for_tier(_tier), do: nil

  def start_link(_opts) do
    GenServer.start_link(__MODULE__, MapSet.new(), name: __MODULE__)
  end

  def create_checkout(uid, payload, success_url, cancel_url) when is_binary(uid) and is_map(payload) do
    with :ok <- ensure_stripe_configured(),
         {:ok, session_params} <- checkout_params(uid, payload, success_url, cancel_url),
         {:ok, session} <- AvatarBackend.Stripe.create_checkout_session(session_params) do
      {:ok, session}
    end
  end

  def handle_webhook(raw_body, signature_header) do
    with :ok <- AvatarBackend.Stripe.verify_webhook_signature(raw_body, signature_header),
         {:ok, event} <- decode_json(raw_body),
         :ok <- ensure_event_once(event) do
      process_event(event)
    end
  end

  @impl true
  def init(state), do: {:ok, state}

  @impl true
  def handle_cast({:mark_event, event_id}, state) do
    trimmed = MapSet.to_list(state)

    next =
      if length(trimmed) >= 1000 do
        trimmed |> Enum.take(-500) |> MapSet.new()
      else
        state
      end

    {:noreply, MapSet.put(next, event_id)}
  end

  defp checkout_params(uid, %{"type" => "plan", "tier" => tier}, success_url, cancel_url) do
    with {:ok, plan} <- fetch_plan(tier),
         {:ok, price_id} <- fetch_price_id(plan.price_env) do
      {:ok,
       %{
         "mode" => "subscription",
         "success_url" => success_url,
         "cancel_url" => cancel_url,
         "client_reference_id" => uid,
         "metadata" => %{
           "uid" => uid,
           "type" => "plan",
           "tier" => tier
         },
         "line_items" => [
           %{
             "price" => price_id,
             "quantity" => 1
           }
         ]
       }}
    end
  end

  defp checkout_params(uid, %{"type" => "topup", "credits" => credits, "amountCents" => amount_cents}, success_url, cancel_url)
       when is_integer(credits) and credits > 0 and is_integer(amount_cents) and amount_cents > 0 do
    {:ok,
     %{
       "mode" => "payment",
       "success_url" => success_url,
       "cancel_url" => cancel_url,
       "client_reference_id" => uid,
       "metadata" => %{
         "uid" => uid,
         "type" => "topup",
         "credits" => Integer.to_string(credits)
       },
       "line_items" => [
         %{
           "price_data" => %{
             "currency" => "usd",
             "unit_amount" => amount_cents,
             "product_data" => %{
               "name" => "Avatar Forge Credit Top-up",
               "description" => "#{credits} generation credits"
             }
           },
           "quantity" => 1
         }
       ]
     }}
  end

  defp checkout_params(_uid, _payload, _success, _cancel), do: {:error, :invalid_checkout_request}

  defp process_event(%{"type" => "checkout.session.completed", "data" => %{"object" => session}}) do
    metadata = Map.get(session, "metadata", %{})
    uid = Map.get(metadata, "uid") || Map.get(session, "client_reference_id")

    case Map.get(metadata, "type") do
      "plan" ->
        tier = Map.get(metadata, "tier", "creator")
        stripe_customer = Map.get(session, "customer")
        stripe_subscription = Map.get(session, "subscription")
        fulfill_plan(uid, tier, stripe_customer, stripe_subscription)

      "topup" ->
        credits =
          metadata
          |> Map.get("credits", "0")
          |> parse_int()

        fulfill_topup(uid, credits)

      other ->
        Logger.warning("Ignoring Stripe checkout with unsupported metadata type: #{inspect(other)}")
        :ok
    end
  end

  defp process_event(%{"type" => type}) do
    Logger.info("Ignoring unsupported Stripe webhook event type #{type}")
    :ok
  end

  defp process_event(_event), do: {:error, :invalid_webhook_event}

  defp fulfill_plan(uid, tier, stripe_customer, stripe_subscription) do
    with {:ok, plan} <- fetch_plan(tier),
         :ok <- AvatarBackend.Firestore.apply_plan_upgrade(uid, tier, plan, stripe_customer, stripe_subscription) do
      Logger.info("Applied Stripe plan upgrade uid=#{uid} tier=#{tier}")
      :ok
    else
      error ->
        Logger.error("Failed to apply Stripe plan upgrade for #{uid}: #{inspect(error)}")
        {:error, :fulfillment_failed}
    end
  end

  defp fulfill_topup(uid, credits) when credits > 0 do
    case AvatarBackend.Firestore.apply_credit_topup(uid, credits) do
      :ok ->
        Logger.info("Applied Stripe credit top-up uid=#{uid} credits=#{credits}")
        :ok

      error ->
        Logger.error("Failed to apply Stripe top-up for #{uid}: #{inspect(error)}")
        {:error, :fulfillment_failed}
    end
  end

  defp fulfill_topup(_uid, _credits), do: {:error, :invalid_topup_amount}

  defp ensure_event_once(%{"id" => event_id}) when is_binary(event_id) do
    if GenServer.call(__MODULE__, {:seen?, event_id}) do
      {:error, :duplicate_event}
    else
      GenServer.cast(__MODULE__, {:mark_event, event_id})
      :ok
    end
  end

  defp ensure_event_once(_event), do: :ok

  @impl true
  def handle_call({:seen?, event_id}, _from, state) do
    {:reply, MapSet.member?(state, event_id), state}
  end

  defp fetch_plan(tier) do
    case Map.get(@plans, tier) do
      nil -> {:error, :invalid_tier}
      plan -> {:ok, plan}
    end
  end

  defp fetch_price_id(env_key) do
    case Application.get_env(:avatar_backend, env_key) do
      value when is_binary(value) and value != "" -> {:ok, value}
      _ -> {:error, :stripe_price_not_configured}
    end
  end

  defp ensure_stripe_configured do
    case Application.get_env(:avatar_backend, :stripe_secret_key) do
      value when is_binary(value) and value != "" -> :ok
      _ -> {:error, :stripe_not_configured}
    end
  end

  defp decode_json(body) do
    {:ok, :json.decode(body)}
  rescue
    _ -> {:error, :bad_json}
  end

  defp parse_int(value) when is_integer(value), do: value

  defp parse_int(value) when is_binary(value) do
    case Integer.parse(value) do
      {number, _} -> number
      :error -> 0
    end
  end

  defp parse_int(_), do: 0
end
