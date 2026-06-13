defmodule AvatarBackend.Avatar do
  @moduledoc """
  Avatar generation pipeline (credit reservation, upstream generation, refunds,
  idempotency) extracted from the previous HTTP server so it can be driven by the
  Phoenix controller.

  This is where domain events are emitted onto Phoenix PubSub via
  `AvatarBackend.Events`: `generation_started`, `generation_completed`,
  `generation_failed`. Events are published on both the per-user topic
  ("user:{uid}") and the per-generation topic ("generation:{request_id}").
  """
  require Logger

  alias AvatarBackend.{
    Credits,
    Events,
    Idempotency,
    ImageStorage,
    OpenRouter,
    RateLimiter,
    RequestLimits
  }

  @doc """
  Runs the full avatar pipeline for an already-authenticated user.

  Returns `{status, body}` where `body` is a JSON-encodable map. Handles
  idempotency reservation/completion/release exactly as the previous server did.
  """
  def generate(uid, token, payload, idempotency_key, request_id)
      when is_binary(uid) and is_map(payload) do
    {status, body} =
      case run_pipeline(uid, token, payload, idempotency_key, request_id) do
        {:ok, response_body} -> {200, response_body}
        {:error, status, response_body} -> {status, response_body}
      end

    cond do
      status != 200 and status != 409 and is_binary(idempotency_key) ->
        Idempotency.release(uid, idempotency_key)

      status == 200 and is_binary(idempotency_key) and is_map(body) ->
        Idempotency.complete(uid, idempotency_key, body)

      true ->
        :ok
    end

    {status, body}
  rescue
    error ->
      Logger.error("Avatar request failed: #{Exception.message(error)}")
      {500, %{"error" => "Internal server error"}}
  end

  defp run_pipeline(uid, token, payload, idempotency_key, request_id) do
    with :ok <- require_idempotency_key(idempotency_key),
         {:ok, idempotency_state} <- maybe_begin_idempotency(uid, idempotency_key) do
      case idempotency_state do
        {:cached, response} ->
          {:ok, Map.put(response, "idempotentReplay", true)}

        :new ->
          run_pipeline_new(uid, token, payload, request_id)
      end
    else
      {:error, :missing_idempotency_key} ->
        {:error, 400, %{"error" => "Idempotency-Key header is required"}}

      {:error, :duplicate_request} ->
        {:error, 409, %{"error" => "Duplicate request"}}
    end
  end

  defp run_pipeline_new(uid, token, payload, request_id) do
    with :ok <- RateLimiter.allow(uid),
         :ok <- RequestLimits.validate_avatar_payload(payload),
         model = normalize_model(Map.get(payload, "model")),
         action = Map.get(payload, "action"),
         cost = get_credit_cost(action, model),
         {:ok, reservation} <-
           Credits.spend_credits(uid, token, cost, model, request_id, action) do
      broadcast(uid, request_id, "generation_started", %{
        "generationId" => request_id,
        "action" => action,
        "model" => model
      })

      case OpenRouter.handle_avatar(payload) do
        {:ok, raw_image_url} ->
          case ImageStorage.store_avatar_image(raw_image_url, uid, request_id) do
            {:ok, image_url} ->
              complete_generation(uid, request_id, cost, reservation, image_url)

            {:error, reason} ->
              refund_after_failure(uid, token, cost, request_id)
              Logger.error("Avatar image storage failed for #{uid}: #{inspect(reason)}")

              broadcast(uid, request_id, "generation_failed", %{
                "generationId" => request_id,
                "error" => "Image storage failed"
              })

              {:error, 502, %{"error" => "Image storage failed"}}
          end

        {:error, reason} ->
          refund_after_failure(uid, token, cost, request_id)

          {status, body} = openrouter_error_response(reason)

          broadcast(uid, request_id, "generation_failed", %{
            "generationId" => request_id,
            "error" => Map.get(body, "error", "Generation failed")
          })

          {:error, status, body}
      end
    else
      {:error, :bad_json} ->
        {:error, 400, %{"error" => "Request body must be valid JSON"}}

      {:error, :invalid_action} ->
        {:error, 400, %{"error" => "Invalid action"}}

      {:error, :invalid_model} ->
        {:error, 400, %{"error" => "Unsupported model"}}

      {:error, :missing_prompt} ->
        {:error, 400, %{"error" => "Prompt is required"}}

      {:error, :missing_image} ->
        {:error, 400, %{"error" => "Image is required"}}

      {:error, :missing_instruction} ->
        {:error, 400, %{"error" => "Instruction is required"}}

      {:error, :payload_too_large} ->
        {:error, 413, %{"error" => "Request payload is too large"}}

      {:error, :insufficient_credits} ->
        {:error, 402, %{"error" => "Insufficient credits"}}

      {:error, :invalid_amount} ->
        {:error, 400, %{"error" => "Invalid credit amount"}}

      {:error, :missing_request_id} ->
        {:error, 400, %{"error" => "Request id is required for credit spends"}}

      {:error, :model_locked} ->
        {:error, 403, %{"error" => "HD Image Generation model is locked on the Free plan"}}

      {:error, :unauthorized} ->
        {:error, 401, %{"error" => "Unauthorized"}}

      {:error, :forbidden} ->
        {:error, 403, %{"error" => "Forbidden"}}

      {:error, :profile_missing} ->
        {:error, 403, %{"error" => "Complete onboarding before generating avatars"}}

      {:error, :rate_limited} ->
        {:error, 429, %{"error" => "Too many requests. Please wait and try again."}}

      {:error, :duplicate_request} ->
        {:error, 409, %{"error" => "Duplicate request"}}

      {:error, :missing_idempotency_key} ->
        {:error, 400, %{"error" => "Idempotency-Key header is required"}}

      {:error, :credits_unavailable} ->
        {:error, 503, %{"error" => "Credit service temporarily unavailable"}}

      {:error, :invalid_uid} ->
        {:error, 401, %{"error" => "Unauthorized"}}

      error ->
        Logger.error("Avatar request failed: #{inspect(error)}")
        {:error, 500, %{"error" => "Internal server error"}}
    end
  end

  defp complete_generation(uid, request_id, cost, reservation, image_url) do
    Logger.info(
      "Avatar request #{request_id} completed for #{uid}: cost=#{cost}, remaining=#{reservation.credits_remaining}"
    )

    response = %{
      "imageUrl" => image_url,
      "creditsRemaining" => reservation.credits_remaining,
      "creditCost" => cost,
      "requestId" => request_id
    }

    broadcast(uid, request_id, "generation_completed", response)
    {:ok, response}
  end

  defp refund_after_failure(uid, token, cost, request_id) do
    case Credits.refund_credits(uid, token, cost, request_id) do
      {:ok, _} -> :ok
      refund_error -> Logger.error("Credit refund failed for #{uid}: #{inspect(refund_error)}")
    end
  end

  defp broadcast(uid, request_id, event, payload) do
    Events.broadcast(Events.user_topic(uid), event, payload)
    Events.broadcast(Events.generation_topic(request_id), event, payload)
  end

  defp require_idempotency_key(key) do
    require? = Application.get_env(:avatar_backend, :require_idempotency_key, false)
    trimmed = if is_binary(key), do: String.trim(key), else: ""

    if require? and trimmed == "" do
      {:error, :missing_idempotency_key}
    else
      :ok
    end
  end

  defp maybe_begin_idempotency(_uid, nil), do: {:ok, :new}

  defp maybe_begin_idempotency(uid, key) when is_binary(key) do
    case Idempotency.begin(uid, key) do
      {:ok, :new} -> {:ok, :new}
      {:ok, {:cached, response}} -> {:ok, {:cached, response}}
      {:error, :in_flight} -> {:error, :duplicate_request}
    end
  end

  defp maybe_begin_idempotency(_uid, _key), do: {:ok, :new}

  defp normalize_model(nil), do: "google/gemini-2.5-flash-image"

  defp normalize_model(model) when model in ["google/nano-banana-2", "gemini-2.5-flash-image"],
    do: "google/gemini-2.5-flash-image"

  defp normalize_model("gemini-3.1-flash-image"), do: "google/gemini-2.5-flash-image"

  defp normalize_model(model) when is_binary(model) and model != "", do: model
  defp normalize_model(_model), do: "google/gemini-2.5-flash-image"

  @doc "Credit cost for an avatar action and upstream model."
  def credit_cost(action \\ "generate", model \\ nil) do
    action = if action in ["edit", "generate"], do: action, else: "generate"
    get_credit_cost(action, normalize_model(model))
  end

  defp get_credit_cost("edit", _model), do: 2
  defp get_credit_cost(_, "google/nano-banana-2-hd"), do: 20
  defp get_credit_cost(_, _), do: 10

  defp openrouter_error_response(:invalid_action), do: {400, %{"error" => "Invalid action"}}

  defp openrouter_error_response(message) when is_binary(message),
    do: {502, %{"error" => message}}

  defp openrouter_error_response(_error), do: {502, %{"error" => "Upstream generation failed"}}
end
