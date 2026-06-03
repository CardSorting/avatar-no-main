defmodule AvatarBackendWeb.BatchController do
  @moduledoc """
  Thin HTTP layer over `AvatarBackend.Batches`. Authentication, App Check and CORS
  are handled by plugs; this controller only shapes input/output.
  """
  use Phoenix.Controller, formats: [:json]

  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.{AvatarJob, Batch}

  @doc "POST /api/batches — create a batch of avatar jobs."
  def create(conn, params) do
    uid = conn.assigns.firebase_uid

    case create_batch(uid, params) do
      {:ok, %Batch{} = batch} ->
        conn |> put_status(:accepted) |> json(Batch.to_map(batch))

      {:error, :empty_batch} ->
        error(conn, 400, "A batch must contain at least one job")

      {:error, :too_many_jobs} ->
        error(conn, 400, "Batch exceeds the maximum of #{Batches.max_jobs_per_batch()} jobs")

      {:error, :missing_prompt} ->
        error(conn, 400, "Every batch job must include a prompt")

      {:error, :invalid_model} ->
        error(conn, 400, "Unsupported model")

      {:error, :invalid_job} ->
        error(conn, 400, "Batch jobs must be objects with a prompt")

      {:error, :invalid_generation_program} ->
        error(conn, 400, "Programmatic generation must be an object or list of objects")

      {:error, :missing_prompt_template} ->
        error(conn, 400, "Programmatic generation must include a promptTemplate")

      {:error, :invalid_variables} ->
        error(
          conn,
          400,
          "Programmatic generation variables must be strings, numbers, booleans, or non-empty lists of those values"
        )

      {:error, :invalid_variant_count} ->
        error(conn, 400, "Programmatic generation variants must be a positive integer")

      {:error, :unresolved_template_variables} ->
        error(
          conn,
          400,
          "Programmatic generation promptTemplate contains variables that were not provided"
        )

      {:error, :invalid_reference_image} ->
        error(conn, 400, "Reference image must be a string")

      {:error, :payload_too_large} ->
        error(conn, 413, "Batch prompt is too large")

      {:error, :reference_image_too_large} ->
        error(conn, 413, "Reference image is too large for queued processing")

      {:error, {:reference_image_storage_failed, _reason}} ->
        error(conn, 502, "Reference image storage failed")

      {:error, _reason} ->
        error(conn, 500, "Could not create batch")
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

  defp batch_attrs(%{"referenceImage" => reference_image}) when is_binary(reference_image) do
    %{reference_image: reference_image}
  end

  defp batch_attrs(_params), do: %{}

  defp error(conn, status, message) do
    conn |> put_status(status) |> json(%{"error" => message})
  end
end
