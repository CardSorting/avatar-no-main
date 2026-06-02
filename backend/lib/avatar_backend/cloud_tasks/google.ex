defmodule AvatarBackend.CloudTasks.Google do
  @moduledoc """
  Production Cloud Tasks adapter. Creates one HTTP-target task per job pointing
  at the external image worker. Authenticated with the service account's
  cloud-platform OAuth token (reusing `AvatarBackend.FirebaseAdmin`).

  Queue-level retry and rate config (maxConcurrentDispatches, maxAttempts) are
  managed in Cloud Tasks itself; Phoenix gates *additional* per-user/global
  concurrency before tasks are ever created.
  """
  @behaviour AvatarBackend.CloudTasks

  require Logger

  alias AvatarBackend.Batches.AvatarJob
  alias AvatarBackend.{FirebaseAdmin, HttpClient}

  @impl true
  def enqueue(%AvatarJob{} = job) do
    with {:ok, worker_url} <- fetch(:worker_url),
         {:ok, token} <- FirebaseAdmin.get_cloud_platform_token() do
      payload = worker_payload(job)
      body = Jason.encode!(%{"task" => %{"httpRequest" => http_request(worker_url, payload)}})
      headers = [{"authorization", "Bearer #{token}"}, {"content-type", "application/json"}]

      case HttpClient.request(:post, tasks_url(), headers, body) do
        {:ok, {{_, status, _}, _h, resp}} when status in 200..299 ->
          {:ok, task_name(resp, job)}

        other ->
          Logger.error("Cloud Tasks enqueue failed for job=#{job.id}: #{inspect(other)}")
          {:error, :cloud_tasks_enqueue_failed}
      end
    end
  end

  @impl true
  def cancel(task_name) do
    with {:ok, token} <- FirebaseAdmin.get_cloud_platform_token() do
      url = "https://cloudtasks.googleapis.com/v2/#{task_name}"
      headers = [{"authorization", "Bearer #{token}"}]

      case HttpClient.request(:delete, url, headers) do
        {:ok, {{_, status, _}, _h, _b}} when status in 200..299 -> :ok
        # Already executed/removed — treat as cancelled.
        {:ok, {{_, 404, _}, _h, _b}} -> :ok
        other -> Logger.warning("Cloud Tasks cancel failed for #{task_name}: #{inspect(other)}")
      end
    end
  end

  defp http_request(worker_url, payload) do
    %{
      "url" => worker_url,
      "httpMethod" => "POST",
      "headers" => %{"Content-Type" => "application/json"},
      "body" => Base.encode64(Jason.encode!(payload))
    }
  end

  defp worker_payload(%AvatarJob{} = job) do
    %{
      "jobId" => job.id,
      "batchId" => job.batch_id,
      "prompt" => job.prompt,
      "model" => job.model,
      "referenceImage" => job.reference_image || batch_reference_image(job.batch_id),
      # The worker reports terminal status back here; secret kept server-side
      # on the worker and verified by Phoenix's WorkerAuth plug.
      "callbackBaseUrl" => "#{config(:callback_base_url)}/api/internal/jobs/#{job.id}"
    }
  end

  defp batch_reference_image(batch_id) do
    case AvatarBackend.Batches.store_impl().get_batch(batch_id) do
      {:ok, %{reference_image: reference_image}} -> reference_image
      _ -> nil
    end
  end

  defp task_name(resp, job) do
    case decode_json(resp) do
      {:ok, %{"name" => name}} when is_binary(name) -> name
      _ -> "unknown/" <> job.id
    end
  end

  defp tasks_url do
    "https://cloudtasks.googleapis.com/v2/projects/#{config(:project_id)}/locations/#{config(:location)}/queues/#{config(:queue)}/tasks"
  end

  defp config(key), do: Application.get_env(:avatar_backend, __MODULE__)[key]

  defp fetch(key) do
    case config(key) do
      value when is_binary(value) and value != "" -> {:ok, value}
      _ -> {:error, {:cloud_tasks_misconfigured, key}}
    end
  end

  defp decode_json(body) do
    {:ok, :json.decode(body)}
  rescue
    _ -> {:error, :bad_json}
  end
end
