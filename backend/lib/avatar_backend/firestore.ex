defmodule AvatarBackend.Firestore do
  require Logger

  @retryable_conflicts [409, 412]
  @max_spend_attempts 3

  @doc """
  Fetches user credit balance and subscription tier from Firestore.
  """
  def get_user_credits(uid, token) do
    with :ok <- validate_uid(uid) do
      url = user_document_url(uid)
      bearer = AvatarBackend.FirebaseAdmin.firestore_bearer_token(token)

      headers = [
        {"authorization", "Bearer #{bearer}"}
      ]

      case AvatarBackend.HttpClient.request(:get, url, headers) do
        {:ok, {{_, 200, _}, _headers, response_body}} ->
          case safe_decode_json(response_body) do
            {:ok, %{"fields" => fields, "updateTime" => update_time}} ->
              extract_credits(fields, update_time)

            {:ok, %{"fields" => fields}} ->
              extract_credits(fields, nil)

            _ ->
              {:error, :invalid_firestore_response}
          end

        {:ok, {{_, 401, _}, _headers, _}} ->
          {:error, :unauthorized}

        {:ok, {{_, 403, _}, _headers, _}} ->
          {:error, :forbidden}

        {:ok, {{_, 404, _}, _headers, _}} ->
          {:error, :profile_missing}

        {:ok, {{_, status, _}, _headers, _body}} ->
          Logger.error("Firestore read failed for #{uid} with status #{status}")
          {:error, :firestore_unavailable}

        {:error, reason} ->
          Logger.error("Firestore read unavailable for #{uid}: #{inspect(reason)}")
          {:error, :firestore_unavailable}
      end
    end
  end

  @doc """
  Atomically reserves credits before a generation request is sent upstream.
  """
  def spend_credits(uid, token, cost, model, request_id \\ nil, action \\ nil) do
    spend_credits(uid, token, cost, model, request_id, action, 1)
  end

  defp spend_credits(uid, token, cost, model, request_id, action, attempt) do
    with {:ok, %{credits_remaining: credits, tier: tier, update_time: update_time}} <- get_user_credits(uid, token),
         :ok <- check_allowance(credits, cost, tier, model),
         {:ok, new_credits} <- write_credits(uid, token, credits - cost, update_time) do
      Logger.info(
        "Credits reserved uid=#{uid} cost=#{cost} remaining=#{new_credits} request=#{request_id || "n/a"} action=#{action || "n/a"}"
      )

      {:ok, %{credits_remaining: new_credits, previous_credits: credits, tier: tier}}
    else
      {:error, :write_conflict} when attempt < @max_spend_attempts ->
        spend_credits(uid, token, cost, model, request_id, action, attempt + 1)

      error ->
        error
    end
  end

  @doc """
  Best-effort credit refund for an upstream generation failure after reservation.
  """
  def refund_credits(uid, token, amount) when amount > 0 do
    case get_user_credits(uid, token) do
      {:ok, %{credits_remaining: credits, credits_limit: limit, update_time: update_time}} ->
        write_credits(uid, token, min(limit, credits + amount), update_time)

      error ->
        error
    end
  end

  def refund_credits(_uid, _token, _amount), do: {:ok, :noop}

  @doc """
  Applies a paid plan upgrade using the Firebase service account.
  """
  def apply_plan_upgrade(uid, tier, plan, stripe_customer \\ nil, stripe_subscription \\ nil) do
    with :ok <- validate_uid(uid),
         {:ok, %{credits_remaining: current_credits, update_time: update_time}} <- get_user_credits_admin(uid) do
      new_credits = max(current_credits, Map.fetch!(plan, :credits_limit))

      subscription =
        %{
          "tier" => tier,
          "planName" => Map.fetch!(plan, :plan_name),
          "creditsRemaining" => new_credits,
          "creditsLimit" => Map.fetch!(plan, :credits_limit),
          "priceMonthly" => Map.fetch!(plan, :price_monthly),
          "status" => "active",
          "expiresAt" => expires_at_ms(),
          "autoRenew" => true
        }
        |> Map.merge(batch_limits_firestore_fields(plan))

      extra_fields =
        %{}
        |> maybe_put_string_field("stripeCustomerId", stripe_customer)
        |> maybe_put_string_field("stripeSubscriptionId", stripe_subscription)

      write_user_fields(uid, subscription, extra_fields, update_time)
    end
  end

  @doc """
  Adds purchased credits up to the user's current plan limit.
  """
  def apply_credit_topup(uid, amount) when is_integer(amount) and amount > 0 do
    with :ok <- validate_uid(uid),
         {:ok, %{credits_remaining: credits, credits_limit: limit, update_time: update_time}} <-
           get_user_credits_admin(uid) do
      new_credits = min(limit, credits + amount)
      write_credits_admin(uid, new_credits, update_time)
    end
  end

  defp get_user_credits_admin(uid) do
    with {:ok, admin_token} <- AvatarBackend.FirebaseAdmin.get_access_token() do
      get_user_credits(uid, admin_token)
    end
  end

  defp write_credits_admin(uid, new_credits, update_time) do
    with {:ok, admin_token} <- AvatarBackend.FirebaseAdmin.get_access_token() do
      write_credits(uid, admin_token, new_credits, update_time)
    end
  end

  defp write_user_fields(uid, subscription, extra_fields, update_time) do
    with {:ok, admin_token} <- AvatarBackend.FirebaseAdmin.get_access_token() do
      url = user_document_url(uid)

      field_paths =
        ["subscription"]
        |> Enum.concat(Map.keys(extra_fields))
        |> Enum.map(&"updateMask.fieldPaths=#{&1}")
        |> Enum.join("&")

      url = "#{url}?#{field_paths}"

      headers = [
        {"authorization", "Bearer #{admin_token}"},
        {"content-type", "application/json"}
      ]

      fields =
        %{
          "subscription" => encode_map(subscription)
        }
        |> Map.merge(encode_extra_fields(extra_fields))

      body =
        %{"fields" => fields}
        |> maybe_put_precondition(update_time)
        |> :json.encode()
        |> IO.iodata_to_binary()

      case AvatarBackend.HttpClient.request(:patch, url, headers, body) do
        {:ok, {{_, 200, _}, _headers, _}} ->
          :ok

        {:ok, {{_, status, _}, _headers, response_body}} ->
          Logger.error("Firestore billing write failed for #{uid} status=#{status} body=#{response_body}")
          {:error, :firestore_write_failed}

        {:error, reason} ->
          Logger.error("Firestore billing write unavailable for #{uid}: #{inspect(reason)}")
          {:error, :firestore_unavailable}
      end
    else
      {:error, :service_account_unconfigured} ->
        {:error, :firestore_unavailable}
    end
  end

  defp encode_extra_fields(extra_fields) do
    Map.new(extra_fields, fn {key, value} -> {key, %{"stringValue" => value}} end)
  end

  defp maybe_put_string_field(map, _key, nil), do: map
  defp maybe_put_string_field(map, _key, ""), do: map

  defp maybe_put_string_field(map, key, value) when is_binary(value) do
    Map.put(map, key, value)
  end

  defp encode_map(map) do
    %{
      "mapValue" => %{
        "fields" =>
          Map.new(map, fn
            {key, value} when is_binary(value) ->
              {key, %{"stringValue" => value}}

            {key, value} when is_integer(value) ->
              {key, %{"integerValue" => Integer.to_string(value)}}

            {key, value} when is_boolean(value) ->
              {key, %{"booleanValue" => value}}
          end)
      }
    }
  end

  defp expires_at_ms do
    System.system_time(:millisecond) + 30 * 24 * 60 * 60 * 1000
  end

  defp write_credits(uid, token, new_credits, update_time) do
    with :ok <- validate_uid(uid) do
      url = "#{user_document_url(uid)}?updateMask.fieldPaths=subscription.creditsRemaining"
      bearer = AvatarBackend.FirebaseAdmin.firestore_bearer_token(token)

      headers = [
        {"authorization", "Bearer #{bearer}"},
        {"content-type", "application/json"}
      ]

      body =
        %{
          "fields" => %{
            "subscription" => %{
              "mapValue" => %{
                "fields" => %{
                  "creditsRemaining" => %{
                    "integerValue" => Integer.to_string(max(0, new_credits))
                  }
                }
              }
            }
          }
        }
        |> maybe_put_precondition(update_time)
        |> :json.encode()
        |> IO.iodata_to_binary()

      case AvatarBackend.HttpClient.request(:patch, url, headers, body) do
        {:ok, {{_, 200, _}, _headers, _}} ->
          {:ok, max(0, new_credits)}

        {:ok, {{_, 401, _}, _headers, _}} ->
          {:error, :unauthorized}

        {:ok, {{_, 403, _}, _headers, _}} ->
          {:error, :forbidden}

        {:ok, {{_, status, _}, _headers, _}} when status in @retryable_conflicts ->
          {:error, :write_conflict}

        {:ok, {{_, status, _}, _headers, response_body}} ->
          Logger.error("Firestore write failed for #{uid} with status #{status}: #{response_body}")
          {:error, :firestore_write_failed}

        {:error, reason} ->
          Logger.error("Firestore write unavailable for #{uid}: #{inspect(reason)}")
          {:error, :firestore_unavailable}
      end
    end
  end

  defp maybe_put_precondition(body, update_time) when is_binary(update_time) do
    Map.put(body, "currentDocument", %{"updateTime" => update_time})
  end

  defp maybe_put_precondition(body, _update_time), do: body

  defp check_allowance(credits, cost, tier, model) do
    cond do
      model == "google/nano-banana-2-hd" and tier == "free" ->
        {:error, :model_locked}

      credits < cost ->
        {:error, :insufficient_credits}

      true ->
        :ok
    end
  end

  defp validate_uid(uid) when is_binary(uid) do
    if String.match?(uid, ~r/^[A-Za-z0-9._-]+$/) and byte_size(uid) <= 128 do
      :ok
    else
      {:error, :invalid_uid}
    end
  end

  defp validate_uid(_uid), do: {:error, :invalid_uid}

  defp safe_decode_json(body) do
    {:ok, :json.decode(body)}
  rescue
    _ -> {:error, :bad_json}
  end

  defp extract_credits(fields, update_time) do
    case fields do
      %{"subscription" => %{"mapValue" => %{"fields" => sub_fields}}} ->
        credits_remaining =
          case Map.get(sub_fields, "creditsRemaining") do
            %{"integerValue" => val} -> String.to_integer(val)
            _ -> {:error, :invalid_subscription}
          end

        credits_limit =
          case Map.get(sub_fields, "creditsLimit") do
            %{"integerValue" => val} -> String.to_integer(val)
            _ -> 50
          end

        tier =
          case Map.get(sub_fields, "tier") do
            %{"stringValue" => val} -> val
            _ -> "free"
          end

        case credits_remaining do
          {:error, _} = error ->
            error

          credits_remaining when is_integer(credits_remaining) ->
            {:ok,
             %{
               credits_remaining: credits_remaining,
               credits_limit: credits_limit,
               tier: tier,
               batch_limits: extract_batch_limits(sub_fields),
               update_time: update_time
             }}
        end

      _ ->
        {:error, :profile_missing}
    end
  end

  defp batch_limits_firestore_fields(plan) do
    case Map.get(plan, :batch_limits) do
      limits when is_map(limits) ->
        %{
          "batchLimits" => %{
            "maxJobsPerBatch" => %{
              "integerValue" => Integer.to_string(Map.fetch!(limits, :max_jobs_per_batch))
            },
            "maxCollectionTiers" => %{
              "integerValue" => Integer.to_string(Map.fetch!(limits, :max_collection_tiers))
            },
            "maxEditsPerTier" => %{
              "integerValue" => Integer.to_string(Map.fetch!(limits, :max_edits_per_tier))
            }
          }
        }

      _ ->
        %{}
    end
  end

  defp extract_batch_limits(sub_fields) do
    case Map.get(sub_fields, "batchLimits") do
      %{"mapValue" => %{"fields" => fields}} ->
        limits = %{
          max_jobs_per_batch: firestore_int(fields, "maxJobsPerBatch"),
          max_collection_tiers: firestore_int(fields, "maxCollectionTiers"),
          max_edits_per_tier: firestore_int(fields, "maxEditsPerTier")
        }

        limits
        |> Enum.reject(fn {_key, value} -> is_nil(value) end)
        |> Map.new()
        |> case do
          map when map == %{} -> nil
          map -> map
        end

      _ ->
        nil
    end
  end

  defp firestore_int(fields, key) do
    case Map.get(fields, key) do
      %{"integerValue" => val} -> String.to_integer(val)
      _ -> nil
    end
  end

  defp user_document_url(uid) do
    "https://firestore.googleapis.com/v1/projects/#{project_id()}/databases/(default)/documents/users/#{URI.encode(uid)}"
  end

  defp project_id do
    Application.get_env(:avatar_backend, :firebase_project_id, "shopmore-1e34b")
  end
end
