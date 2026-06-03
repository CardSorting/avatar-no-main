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
    case create_batch(uid, params) do
      {:ok, %Batch{} = batch} ->
        response = Batch.to_map(batch)
        complete_idempotent_batch(uid, idempotency_key, response)
        conn |> put_status(:accepted) |> json(response)

      {:error, reason} ->
        release_idempotent_batch(uid, idempotency_key)
        render_batch_error(conn, reason, "Could not create batch")
    end
  end

  @doc "POST /api/batches/preview — expand and validate a programmatic batch without scheduling."
  def preview(conn, params) do
    case Batches.preview_programmatic_batch(
           preview_spec(params),
           batch_attrs(params),
           sample_limit(params)
         ) do
      {:ok, preview} ->
        json(conn, preview_payload(preview))

      {:error, reason} ->
        render_batch_error(conn, reason, "Could not preview batch")
    end
  end

  defp create_batch(uid, params) do
    case programmatic_spec(params) do
      nil -> Batches.create_batch(uid, job_specs(params), batch_attrs(params))
      spec -> Batches.create_programmatic_batch(uid, spec, batch_attrs(params))
    end
  end

  @doc "GET /api/batches/:id — batch state and jobs."
  def show(conn, %{"id" => batch_id}) do
    uid = conn.assigns.firebase_uid

    case Batches.get_batch(batch_id) do
      {:ok, %Batch{user_id: ^uid} = batch} ->
        jobs = batch_id |> Batches.list_jobs() |> Enum.map(&AvatarJob.to_map/1)
        json(conn, Map.put(Batch.to_map(batch), "jobs", jobs))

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

  defp preview_payload(%{total_jobs: total_jobs, sample_jobs: sample_jobs}) do
    %{
      "totalJobs" => total_jobs,
      "sampleJobs" => Enum.map(sample_jobs, &preview_job_payload/1)
    }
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

    case Map.get(edit, :parent_style_id) do
      nil -> payload
      parent_style_id -> Map.put(payload, "parentStyleId", parent_style_id)
    end
  end

  defp batch_attrs(%{"referenceImage" => reference_image}) when is_binary(reference_image) do
    %{reference_image: reference_image}
  end

  defp batch_attrs(_params), do: %{}

  defp error(conn, status, message) do
    conn |> put_status(status) |> json(%{"error" => message})
  end

  defp render_batch_error(conn, :empty_batch, _fallback),
    do: error(conn, 400, "A batch must contain at least one job")

  defp render_batch_error(conn, :too_many_jobs, _fallback),
    do: error(conn, 400, "Batch exceeds the maximum of #{Batches.max_jobs_per_batch()} jobs")

  defp render_batch_error(conn, :missing_prompt, _fallback),
    do: error(conn, 400, "Every batch job must include a prompt")

  defp render_batch_error(conn, :invalid_model, _fallback),
    do: error(conn, 400, "Unsupported model")

  defp render_batch_error(conn, :invalid_job, _fallback),
    do: error(conn, 400, "Batch jobs must be objects with a prompt")

  defp render_batch_error(conn, :invalid_style_edits, _fallback),
    do: error(conn, 400, "Style edits must be objects with id and prompt")

  defp render_batch_error(conn, :invalid_collection_tiers, _fallback),
    do:
      error(
        conn,
        400,
        "Collection tiers must start at tier 1, use unique tier numbers, and reference valid parent tiers"
      )

  defp render_batch_error(conn, :invalid_generation_program, _fallback),
    do: error(conn, 400, "Programmatic generation must be an object or list of objects")

  defp render_batch_error(conn, :missing_prompt_template, _fallback),
    do: error(conn, 400, "Programmatic generation must include a promptTemplate")

  defp render_batch_error(conn, :invalid_prompt_parts, _fallback),
    do:
      error(conn, 400, "Programmatic generation promptParts must contain strings or text objects")

  defp render_batch_error(conn, :invalid_variables, _fallback) do
    error(
      conn,
      400,
      "Programmatic generation variables must be strings, numbers, booleans, or non-empty lists of those values"
    )
  end

  defp render_batch_error(conn, :invalid_variant_count, _fallback),
    do: error(conn, 400, "Programmatic generation variants must be a positive integer")

  defp render_batch_error(conn, :invalid_matrix_strategy, _fallback),
    do: error(conn, 400, "Programmatic generation matrixStrategy must be cartesian or zip")

  defp render_batch_error(conn, :invalid_zip_variables, _fallback),
    do:
      error(
        conn,
        400,
        "Programmatic generation zip variables must have the same number of values"
      )

  defp render_batch_error(conn, :invalid_matrix_rows, _fallback),
    do:
      error(
        conn,
        400,
        "Programmatic generation include/exclude rows must be objects with scalar values"
      )

  defp render_batch_error(conn, :too_many_matrix_rows, _fallback),
    do: error(conn, 400, "Programmatic generation has too many include/exclude rows")

  defp render_batch_error(conn, :invalid_procedural_request, _fallback),
    do: error(conn, 400, "Procedural prompt generation request is invalid")

  defp render_batch_error(conn, :invalid_procedural_prompt_response, _fallback),
    do: error(conn, 502, "Procedural prompt planner returned an invalid response")

  defp render_batch_error(conn, :procedural_prompt_count_mismatch, _fallback),
    do: error(conn, 502, "Procedural prompt planner returned the wrong number of prompts")

  defp render_batch_error(conn, :duplicate_procedural_prompts, _fallback),
    do: error(conn, 502, "Procedural prompt planner returned duplicate prompts")

  defp render_batch_error(conn, {:procedural_prompt_planner_failed, _reason}, _fallback),
    do: error(conn, 502, "Procedural prompt planner failed")

  defp render_batch_error(conn, :too_many_variables, _fallback),
    do: error(conn, 400, "Programmatic generation has too many variables")

  defp render_batch_error(conn, :too_many_variable_values, _fallback),
    do: error(conn, 400, "Programmatic generation has too many values for a variable")

  defp render_batch_error(conn, :unresolved_template_variables, _fallback) do
    error(
      conn,
      400,
      "Programmatic generation promptTemplate contains variables that were not provided"
    )
  end

  defp render_batch_error(conn, :invalid_reference_image, _fallback),
    do: error(conn, 400, "Reference image must be a string")

  defp render_batch_error(conn, :payload_too_large, _fallback),
    do: error(conn, 413, "Batch prompt is too large")

  defp render_batch_error(conn, :reference_image_too_large, _fallback),
    do: error(conn, 413, "Reference image is too large for queued processing")

  defp render_batch_error(conn, {:reference_image_storage_failed, _reason}, _fallback),
    do: error(conn, 502, "Reference image storage failed")

  defp render_batch_error(conn, _reason, fallback), do: error(conn, 500, fallback)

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
