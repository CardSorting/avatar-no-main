defmodule AvatarBackend.Batches.JobRunner do
  @moduledoc """
  Runs a single batch job locally: OpenRouter generation, image storage, orchestrator report.
  """
  require Logger

  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.AvatarJob
  alias AvatarBackend.{ImageStorage, OpenRouter}

  @doc "Executes one avatar job and reports started/completed/failed to the orchestrator."
  def run(%AvatarJob{} = job) do
    case Batches.store_impl().get_job(job.id) do
      {:ok, %AvatarJob{status: status}} when status in [:cancelled, :completed, :failed] ->
        :ignored

      {:ok, _} ->
        Batches.report(job.id, :started, %{})

        case generate_and_store(job) do
          {:ok, image_url} ->
            Batches.report(job.id, :completed, %{"imageUrl" => image_url})

          {:error, reason} ->
            Batches.report(job.id, :failed, %{"error" => format_error(reason)})
        end

      :error ->
        {:error, :unknown_job}
    end
  end

  defp generate_and_store(%AvatarJob{} = job) do
    payload = %{
      "action" => "generate",
      "prompt" => job.prompt,
      "model" => job.model,
      "referenceImage" => job.reference_image || batch_reference_image(job.batch_id)
    }

    with {:ok, raw_image_url} <- OpenRouter.handle_avatar(payload),
         {:ok, image_url} <- ImageStorage.store_avatar_image(raw_image_url, job.user_id, job.id) do
      {:ok, image_url}
    end
  end

  defp batch_reference_image(batch_id) do
    case Batches.store_impl().get_batch(batch_id) do
      {:ok, %{reference_image: reference_image}} -> reference_image
      _ -> nil
    end
  end

  defp format_error(reason) when is_binary(reason), do: reason
  defp format_error(reason), do: inspect(reason)
end
