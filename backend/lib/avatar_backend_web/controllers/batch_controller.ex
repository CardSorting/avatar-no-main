defmodule AvatarBackendWeb.BatchController do
  @moduledoc """
  Thin HTTP layer over `AvatarBackend.Batches`. Authentication, App Check and CORS
  are handled by plugs; this controller only shapes input/output.
  """
  use Phoenix.Controller, formats: [:json]
  import Plug.Conn

  alias AvatarBackend.Idempotency
  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.{AvatarJob, Batch}
  alias AvatarBackendWeb.BatchErrors

  @doc "POST /api/batches — create a batch of avatar jobs."
  def create(conn, params) do
    uid = conn.assigns.firebase_uid

    idempotency_key = idempotency_key(conn)
    fingerprint = request_fingerprint(params)

    case begin_idempotent_batch(uid, idempotency_key, fingerprint) do
      {:ok, :new} ->
        complete_create(conn, uid, params, idempotency_key)

      {:ok, {:cached, response}} ->
        conn |> put_status(:accepted) |> json(Map.put(response, "idempotentReplay", true))

      {:error, :in_flight} ->
        error(conn, 409, "Duplicate batch request")

      {:error, :key_reused_with_different_request} ->
        error(conn, 409, "Idempotency-Key was already used with a different batch request")
    end
  end

  defp complete_create(conn, uid, params, idempotency_key) do
    case create_batch(conn, uid, params) do
      {:ok, %Batch{} = batch} ->
        response = Batch.to_map(batch)
        complete_idempotent_batch(uid, idempotency_key, response)
        conn |> put_status(:accepted) |> json(response)

      {:error, reason} ->
        release_idempotent_batch(uid, idempotency_key)
        BatchErrors.render(conn, reason, "Could not create batch", user_limits(conn))
    end
  end

  @doc "POST /api/batches/preview — expand and validate a programmatic batch without scheduling."
  def preview(conn, params) do
    limits = user_limits(conn)

    case Batches.preview_programmatic_batch(
           preview_spec(params),
           batch_attrs(params),
           sample_limit(params),
           limits: limits,
           warning_severity: warning_severity(params)
         ) do
      {:ok, preview} ->
        json(conn, preview_payload(preview))

      {:error, reason} ->
        BatchErrors.render(conn, reason, "Could not preview batch", limits)
    end
  end

  defp create_batch(conn, uid, params) do
    attrs = batch_request_attrs(conn, params)

    case programmatic_spec(params) do
      nil -> Batches.create_batch(uid, job_specs(params), attrs)
      spec -> Batches.create_programmatic_batch(uid, spec, attrs)
    end
  end

  @doc "GET /api/batches/schema — JSON Schema for batch API payloads."
  def schema(conn, _params) do
    conn
    |> put_resp_content_type("application/schema+json")
    |> json(batch_api_schema())
  end

  @doc "GET /api/batches/openapi — OpenAPI 3.1 document for batch endpoints."
  def openapi(conn, _params) do
    conn
    |> put_resp_content_type("application/vnd.oai.openapi+json")
    |> json(batch_openapi_document())
  end

  @doc "GET /api/batches/limits — configured batch orchestration quotas."
  def limits(conn, _params) do
    json(conn, limits_payload(user_limits(conn)))
  end

  @doc "GET /api/batches/:id — batch state and jobs."
  def show(conn, %{"id" => batch_id}) do
    uid = conn.assigns.firebase_uid

    case Batches.get_batch(batch_id) do
      {:ok, %Batch{user_id: ^uid} = batch} ->
        jobs = batch_id |> Batches.list_jobs() |> Enum.map(&AvatarJob.to_map/1)

        payload =
          batch
          |> Batch.to_map()
          |> Batches.enrich_batch_map(batch_id)
          |> Map.put("jobs", jobs)

        json(conn, payload)

      {:ok, _other} ->
        error(conn, 403, "Forbidden")

      :error ->
        error(conn, 404, "Batch not found")
    end
  end

  @doc "DELETE /api/batches/:id — cancel a batch."
  def cancel(conn, %{"id" => batch_id}) do
    uid = conn.assigns.firebase_uid

    case Batches.cancel_batch(uid, batch_id) do
      {:ok, %Batch{} = batch} -> json(conn, Batch.to_map(batch))
      {:ok, _} -> json(conn, %{"status" => "cancelled"})
      {:error, :forbidden} -> error(conn, 403, "Forbidden")
      {:error, :not_found} -> error(conn, 404, "Batch not found")
    end
  end

  # Accepts either a list of specs under "jobs", or a flat list of "prompts".
  defp job_specs(%{"jobs" => jobs}) when is_list(jobs), do: jobs

  defp job_specs(%{"prompts" => prompts}) when is_list(prompts) do
    Enum.map(prompts, fn prompt -> %{"prompt" => prompt} end)
  end

  defp job_specs(_params), do: []

  defp programmatic_spec(params) do
    Map.get(params, "programmatic") ||
      Map.get(params, "automation") ||
      Map.get(params, "generation") ||
      Map.get(params, "generations")
  end

  defp preview_spec(params), do: programmatic_spec(params) || params

  defp sample_limit(%{"sampleLimit" => value}) when is_integer(value), do: min(max(value, 0), 25)

  defp sample_limit(%{"sampleLimit" => value}) when is_binary(value) do
    case Integer.parse(String.trim(value)) do
      {parsed, ""} -> min(max(parsed, 0), 25)
      _ -> 10
    end
  end

  defp sample_limit(_params), do: 10

  defp preview_payload(%{total_jobs: total_jobs, sample_jobs: sample_jobs} = preview) do
    payload = %{
      "totalJobs" => total_jobs,
      "sampleJobs" => Enum.map(sample_jobs, &preview_job_payload/1)
    }

    case Map.get(preview, :collection_summary) do
      nil ->
        payload

      summary ->
        Map.put(payload, "collectionSummary", collection_summary_payload(summary))
    end
  end

  defp collection_summary_payload(summary) do
    payload = %{
      "totalEdits" => summary.total_edits,
      "maxTier" => summary.max_tier,
      "editsPerAvatar" => Map.get(summary, :edits_per_avatar, 0),
      "jobsPerAvatar" => Map.get(summary, :jobs_per_avatar, 1),
      "tiers" =>
        summary.tiers
        |> Enum.map(fn {tier, count} -> {Integer.to_string(tier), count} end)
        |> Map.new()
    }

    payload =
      if Map.has_key?(summary, :warnings) do
        Map.put(payload, "warnings", Enum.map(summary.warnings, &warning_payload/1))
      else
        payload
      end

    case Map.get(summary, :budget) do
      nil -> payload
      budget -> Map.put(payload, "budget", budget_payload(budget))
    end
  end

  defp warning_payload(warning) do
    %{
      "severity" => warning.severity,
      "code" => Atom.to_string(warning.code),
      "message" => warning.message,
      "current" => warning.current,
      "limit" => warning.limit,
      "utilization" => warning.utilization
    }
    |> maybe_put_warning_field("tier", Map.get(warning, :tier))
  end

  defp maybe_put_warning_field(payload, _key, nil), do: payload
  defp maybe_put_warning_field(payload, key, value), do: Map.put(payload, key, value)

  defp budget_payload(budget) do
    %{
      "maxJobsPerBatch" => budget.max_jobs_per_batch,
      "maxCollectionTiers" => budget.max_collection_tiers,
      "maxEditsPerTier" => budget.max_edits_per_tier,
      "totalJobs" => budget.total_jobs,
      "jobsRemaining" => budget.jobs_remaining,
      "jobsPerAvatar" => budget.jobs_per_avatar,
      "avatarCount" => budget.avatar_count,
      "utilization" => budget.utilization
    }
  end

  defp limits_payload(limits) do
    %{
      "maxJobsPerBatch" => limits.max_jobs_per_batch,
      "maxCollectionTiers" => limits.max_collection_tiers,
      "maxEditsPerTier" => limits.max_edits_per_tier,
      "maxPromptChars" => limits.max_prompt_chars,
      "maxGlobalConcurrency" => limits.max_global_concurrency,
      "maxPerUserConcurrency" => limits.max_per_user_concurrency,
      "subscriptionTier" => Map.get(limits, :subscription_tier, "free")
    }
  end

  defp batch_api_schema do
    schema_path = Application.app_dir(:avatar_backend, "priv/schemas/batch-api.schema.json")

    case File.read(schema_path) do
      {:ok, body} ->
        case Jason.decode(body) do
          {:ok, schema} -> schema
          _ -> %{"error" => "Invalid batch API schema on disk"}
        end

      {:error, _} ->
        %{"error" => "Batch API schema not found"}
    end
  end

  defp batch_openapi_document do
    openapi_path = Application.app_dir(:avatar_backend, "priv/schemas/batch-api.openapi.json")

    case File.read(openapi_path) do
      {:ok, body} ->
        case Jason.decode(body) do
          {:ok, document} -> document
          _ -> %{"error" => "Invalid batch OpenAPI document on disk"}
        end

      {:error, _} ->
        %{"error" => "Batch OpenAPI document not found"}
    end
  end

  defp preview_job_payload(spec) do
    %{
      "prompt" => spec.prompt,
      "model" => spec.model,
      "referenceImage" => nil,
      "styleEdits" => Enum.map(spec.style_edits || [], &preview_style_edit_payload/1)
    }
  end

  defp preview_style_edit_payload(edit) do
    payload = %{
      "id" => edit.id,
      "prompt" => edit.prompt,
      "model" => edit.model
    }

    payload =
      case Map.get(edit, :parent_style_id) do
        nil -> payload
        parent_style_id -> Map.put(payload, "parentStyleId", parent_style_id)
      end

    payload =
      case Map.get(edit, :tier) do
        nil -> payload
        tier -> Map.put(payload, "tier", tier)
      end

    case Map.get(edit, :gacha_tier) do
      nil -> payload
      gacha_tier -> Map.put(payload, "gachaTier", gacha_tier)
    end
  end

  defp batch_attrs(%{"referenceImage" => reference_image, "webhookUrl" => webhook_url})
       when is_binary(reference_image) and is_binary(webhook_url) do
    %{reference_image: reference_image, webhook_url: webhook_url}
  end

  defp batch_attrs(%{"referenceImage" => reference_image}) when is_binary(reference_image) do
    %{reference_image: reference_image}
  end

  defp batch_attrs(%{"webhookUrl" => webhook_url}) when is_binary(webhook_url) do
    %{webhook_url: webhook_url}
  end

  defp batch_attrs(_params), do: %{}

  defp batch_request_attrs(conn, params) do
    batch_attrs(params) |> Map.put(:limits, user_limits(conn))
  end

  defp user_limits(conn) do
    Batches.batch_limits_for_user(conn.assigns.firebase_uid, conn.assigns[:id_token])
  end

  defp warning_severity(%{"warningSeverity" => severity}) when is_binary(severity) do
    case String.downcase(String.trim(severity)) do
      "critical" -> :critical
      "none" -> :none
      _ -> :all
    end
  end

  defp warning_severity(_params), do: :all

  defp error(conn, status, message) do
    conn |> put_status(status) |> json(%{"error" => message, "errorCode" => "request_error"})
  end

  defp idempotency_key(conn) do
    conn
    |> get_req_header("idempotency-key")
    |> List.first()
    |> normalize_idempotency_key()
  end

  defp normalize_idempotency_key(key) when is_binary(key) do
    case String.trim(key) do
      "" -> nil
      trimmed -> "batch:" <> String.slice(trimmed, 0, 192)
    end
  end

  defp normalize_idempotency_key(_key), do: nil

  defp begin_idempotent_batch(_uid, nil, _fingerprint), do: {:ok, :new}
  defp begin_idempotent_batch(uid, key, fingerprint), do: Idempotency.begin(uid, key, fingerprint)

  defp complete_idempotent_batch(_uid, nil, _response), do: :ok
  defp complete_idempotent_batch(uid, key, response), do: Idempotency.complete(uid, key, response)

  defp release_idempotent_batch(_uid, nil), do: :ok
  defp release_idempotent_batch(uid, key), do: Idempotency.release(uid, key)

  defp request_fingerprint(params) do
    :sha256
    |> :crypto.hash(:erlang.term_to_binary(canonicalize(params)))
    |> Base.encode16(case: :lower)
  end

  defp canonicalize(map) when is_map(map) do
    map
    |> Enum.map(fn {key, value} -> {to_string(key), canonicalize(value)} end)
    |> Enum.sort_by(fn {key, _value} -> key end)
  end

  defp canonicalize(list) when is_list(list), do: Enum.map(list, &canonicalize/1)
  defp canonicalize(value), do: value
end
