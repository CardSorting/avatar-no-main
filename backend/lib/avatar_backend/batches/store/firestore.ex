defmodule AvatarBackend.Batches.Store.Firestore do
  @moduledoc """
  Firestore-backed batch/job store for production. Keeps Firestore as the durable
  source of truth using the Firebase service account (admin) credentials and the
  same REST patterns as `AvatarBackend.Firestore`.

  Collections: `batches/{id}` and `avatar_jobs/{id}` (top-level, each carrying a
  `user_id` field). Adjust collection paths/rules to taste; the orchestrator does
  not depend on the physical layout.
  """
  @behaviour AvatarBackend.Batches.Store

  require Logger

  alias AvatarBackend.Batches.{AvatarJob, Batch}
  alias AvatarBackend.{FirebaseAdmin, HttpClient}

  @batches "batches"
  @jobs "avatar_jobs"
  @known_statuses ~w[waiting pending dispatched running completed failed cancelled]
  @known_kinds ~w[base edit]

  @impl true
  def create_batch(%Batch{} = batch, jobs) do
    writes =
      [%{"update" => document(@batches, batch.id, batch_fields(batch))}] ++
        Enum.map(jobs, fn %AvatarJob{} = job ->
          %{"update" => document(@jobs, job.id, job_fields(job))}
        end)

    commit(writes)
  end

  @impl true
  def get_batch(batch_id) do
    case get_document(@batches, batch_id) do
      {:ok, fields} -> {:ok, decode_batch(batch_id, fields)}
      _ -> :error
    end
  end

  @impl true
  def get_job(job_id) do
    case get_document(@jobs, job_id) do
      {:ok, fields} -> {:ok, decode_job(job_id, fields)}
      _ -> :error
    end
  end

  @impl true
  def list_recoverable_batches do
    [:pending, :running]
    |> Enum.flat_map(&query_batches_by_status/1)
    |> Enum.uniq_by(& &1.id)
  end

  @impl true
  def list_jobs(batch_id) do
    query = %{
      "structuredQuery" => %{
        "from" => [%{"collectionId" => @jobs}],
        "where" => %{
          "fieldFilter" => %{
            "field" => %{"fieldPath" => "batch_id"},
            "op" => "EQUAL",
            "value" => %{"stringValue" => batch_id}
          }
        }
      }
    }

    case run_query(query) do
      {:ok, rows} ->
        for %{"document" => %{"name" => name, "fields" => fields}} <- rows do
          decode_job(id_from_name(name), fields)
        end

      _ ->
        []
    end
  end

  @impl true
  def update_batch(batch_id, attrs) do
    attrs = Map.put_new(attrs, :updated_at, DateTime.utc_now())

    with :ok <- patch(@batches, batch_id, encode_attrs(attrs)),
         {:ok, batch} <- get_batch(batch_id) do
      {:ok, batch}
    end
  end

  @impl true
  def update_job(job_id, attrs) do
    attrs = Map.put_new(attrs, :updated_at, DateTime.utc_now())

    with :ok <- patch(@jobs, job_id, encode_attrs(attrs)),
         {:ok, job} <- get_job(job_id) do
      {:ok, job}
    end
  end

  # --- Firestore REST plumbing -------------------------------------------------

  defp commit(writes) do
    url = "#{base_url()}:commit"
    body = %{"writes" => writes} |> Jason.encode!()

    case authed_request(:post, url, body) do
      {:ok, {{_, status, _}, _h, _b}} when status in 200..299 -> :ok
      other -> log_error("commit", other)
    end
  end

  defp patch(collection, id, fields) do
    mask = fields |> Map.keys() |> Enum.map_join("&", &"updateMask.fieldPaths=#{&1}")
    url = "#{document_url(collection, id)}?#{mask}"
    body = %{"fields" => fields} |> Jason.encode!()

    case authed_request(:patch, url, body) do
      {:ok, {{_, status, _}, _h, _b}} when status in 200..299 -> :ok
      other -> log_error("patch #{collection}/#{id}", other)
    end
  end

  defp get_document(collection, id) do
    case authed_request(:get, document_url(collection, id), nil) do
      {:ok, {{_, 200, _}, _h, body}} ->
        case decode_json(body) do
          {:ok, %{"fields" => fields}} -> {:ok, fields}
          _ -> :error
        end

      _ ->
        :error
    end
  end

  defp run_query(query) do
    url = "#{base_url()}:runQuery"
    body = Jason.encode!(query)

    case authed_request(:post, url, body) do
      {:ok, {{_, 200, _}, _h, resp}} ->
        case decode_json(resp) do
          {:ok, rows} when is_list(rows) -> {:ok, rows}
          _ -> :error
        end

      other ->
        log_error("runQuery", other)
    end
  end

  defp query_batches_by_status(status) do
    query = %{
      "structuredQuery" => %{
        "from" => [%{"collectionId" => @batches}],
        "where" => %{
          "fieldFilter" => %{
            "field" => %{"fieldPath" => "status"},
            "op" => "EQUAL",
            "value" => %{"stringValue" => Atom.to_string(status)}
          }
        }
      }
    }

    case run_query(query) do
      {:ok, rows} ->
        for %{"document" => %{"name" => name, "fields" => fields}} <- rows do
          decode_batch(id_from_name(name), fields)
        end

      _ ->
        []
    end
  end

  defp authed_request(method, url, body) do
    case FirebaseAdmin.get_access_token() do
      {:ok, token} ->
        headers = [{"authorization", "Bearer #{token}"}, {"content-type", "application/json"}]
        HttpClient.request(method, url, headers, body)

      {:error, reason} ->
        {:error, {:service_account_unconfigured, reason}}
    end
  end

  # --- encoding / decoding -----------------------------------------------------

  defp batch_fields(%Batch{} = b) do
    encode_attrs(%{
      user_id: b.user_id,
      status: b.status,
      total_jobs: b.total_jobs,
      completed_jobs: b.completed_jobs,
      failed_jobs: b.failed_jobs,
      cancelled_jobs: b.cancelled_jobs,
      reference_image: b.reference_image,
      webhook_url: b.webhook_url,
      created_at: b.created_at,
      updated_at: b.updated_at
    })
  end

  defp job_fields(%AvatarJob{} = j) do
    encode_attrs(%{
      batch_id: j.batch_id,
      user_id: j.user_id,
      status: j.status,
      kind: j.kind,
      prompt: j.prompt,
      model: j.model,
      reference_image: j.reference_image,
      image_url: j.image_url,
      error: j.error,
      task_name: j.task_name,
      parent_job_id: j.parent_job_id,
      collection_id: j.collection_id,
      style_id: j.style_id,
      style_tier: j.style_tier,
      gacha_tier: j.gacha_tier,
      attempts: j.attempts,
      created_at: j.created_at,
      updated_at: j.updated_at
    })
  end

  defp encode_attrs(attrs) do
    Map.new(attrs, fn {key, value} -> {Atom.to_string(key), encode_value(value)} end)
  end

  defp encode_value(nil), do: %{"nullValue" => nil}
  defp encode_value(value) when is_binary(value), do: %{"stringValue" => value}

  defp encode_value(value) when is_integer(value),
    do: %{"integerValue" => Integer.to_string(value)}

  defp encode_value(value) when is_atom(value), do: %{"stringValue" => Atom.to_string(value)}
  defp encode_value(%DateTime{} = dt), do: %{"timestampValue" => DateTime.to_iso8601(dt)}

  defp decode_batch(id, fields) do
    %Batch{
      id: id,
      user_id: str(fields, "user_id"),
      total_jobs: int(fields, "total_jobs"),
      status: status(fields, "status"),
      completed_jobs: int(fields, "completed_jobs"),
      failed_jobs: int(fields, "failed_jobs"),
      cancelled_jobs: int(fields, "cancelled_jobs"),
      reference_image: str(fields, "reference_image"),
      webhook_url: str(fields, "webhook_url"),
      created_at: ts(fields, "created_at"),
      updated_at: ts(fields, "updated_at")
    }
  end

  defp decode_job(id, fields) do
    %AvatarJob{
      id: id,
      batch_id: str(fields, "batch_id"),
      user_id: str(fields, "user_id"),
      prompt: str(fields, "prompt"),
      status: status(fields, "status"),
      kind: kind(fields, "kind"),
      model: str(fields, "model"),
      reference_image: str(fields, "reference_image"),
      image_url: str(fields, "image_url"),
      error: str(fields, "error"),
      task_name: str(fields, "task_name"),
      parent_job_id: str(fields, "parent_job_id"),
      collection_id: str(fields, "collection_id"),
      style_id: str(fields, "style_id"),
      style_tier: optional_int(fields, "style_tier"),
      gacha_tier: str(fields, "gacha_tier"),
      attempts: int(fields, "attempts"),
      created_at: ts(fields, "created_at"),
      updated_at: ts(fields, "updated_at")
    }
  end

  defp str(fields, key) do
    case Map.get(fields, key) do
      %{"stringValue" => v} -> v
      _ -> nil
    end
  end

  defp int(fields, key) do
    case Map.get(fields, key) do
      %{"integerValue" => v} when is_binary(v) -> String.to_integer(v)
      %{"integerValue" => v} when is_integer(v) -> v
      _ -> 0
    end
  end

  defp optional_int(fields, key) do
    case Map.get(fields, key) do
      %{"integerValue" => v} when is_binary(v) ->
        case Integer.parse(v) do
          {0, ""} -> nil
          {parsed, ""} -> parsed
          _ -> nil
        end

      %{"integerValue" => v} when is_integer(v) and v > 0 ->
        v

      %{"nullValue" => nil} ->
        nil

      _ ->
        nil
    end
  end

  defp status(fields, key) do
    case str(fields, key) do
      value when value in @known_statuses -> String.to_existing_atom(value)
      _ -> :pending
    end
  end

  defp kind(fields, key) do
    case str(fields, key) do
      value when value in @known_kinds -> String.to_existing_atom(value)
      _ -> :base
    end
  end

  defp ts(fields, key) do
    case Map.get(fields, key) do
      %{"timestampValue" => v} when is_binary(v) ->
        case DateTime.from_iso8601(v) do
          {:ok, dt, _} -> dt
          _ -> nil
        end

      _ ->
        nil
    end
  end

  defp document(collection, id, fields) do
    %{"name" => document_name(collection, id), "fields" => fields}
  end

  defp document_url(collection, id), do: "#{base_url()}/#{collection}/#{URI.encode(id)}"
  defp document_name(collection, id), do: "#{document_path()}/#{collection}/#{id}"

  defp base_url do
    "https://firestore.googleapis.com/v1/#{document_path()}"
  end

  defp document_path do
    "projects/#{project_id()}/databases/(default)/documents"
  end

  defp id_from_name(name), do: name |> String.split("/") |> List.last()

  defp project_id, do: Application.get_env(:avatar_backend, :firebase_project_id)

  defp decode_json(body) do
    {:ok, :json.decode(body)}
  rescue
    _ -> {:error, :bad_json}
  end

  defp log_error(op, result) do
    Logger.error("Firestore batch store #{op} failed: #{inspect(result)}")
    {:error, :firestore_unavailable}
  end
end
