defmodule AvatarBackend.Batches.Batch do
  @moduledoc "A batch of avatar generation jobs created by a single user action."

  @type status :: :pending | :running | :completed | :failed | :cancelled

  @type t :: %__MODULE__{
          id: String.t(),
          user_id: String.t(),
          status: status(),
          total_jobs: non_neg_integer(),
          completed_jobs: non_neg_integer(),
          failed_jobs: non_neg_integer(),
          cancelled_jobs: non_neg_integer(),
          reference_image: String.t() | nil,
          webhook_url: String.t() | nil,
          created_at: DateTime.t(),
          updated_at: DateTime.t()
        }

  @enforce_keys [:id, :user_id, :total_jobs]
  defstruct id: nil,
            user_id: nil,
            status: :pending,
            total_jobs: 0,
            completed_jobs: 0,
            failed_jobs: 0,
            cancelled_jobs: 0,
            reference_image: nil,
            webhook_url: nil,
            created_at: nil,
            updated_at: nil

  @doc "Fraction of the batch that has reached a terminal state, 0.0..1.0."
  def progress(%__MODULE__{total_jobs: 0}), do: 1.0

  def progress(%__MODULE__{} = batch) do
    finished = batch.completed_jobs + batch.failed_jobs + batch.cancelled_jobs
    Float.round(finished / batch.total_jobs, 4)
  end

  @doc "True once every job has reached a terminal state."
  def finished?(%__MODULE__{} = batch) do
    batch.completed_jobs + batch.failed_jobs + batch.cancelled_jobs >= batch.total_jobs
  end

  @doc "Serializable map for PubSub payloads and JSON responses."
  def to_map(%__MODULE__{} = batch) do
    %{
      "id" => batch.id,
      "userId" => batch.user_id,
      "status" => Atom.to_string(batch.status),
      "totalJobs" => batch.total_jobs,
      "completedJobs" => batch.completed_jobs,
      "failedJobs" => batch.failed_jobs,
      "cancelledJobs" => batch.cancelled_jobs,
      "referenceImage" => nil,
      "webhookUrl" => batch.webhook_url,
      "progress" => progress(batch),
      "createdAt" => to_iso8601(batch.created_at),
      "updatedAt" => to_iso8601(batch.updated_at)
    }
  end

  defp to_iso8601(%DateTime{} = dt), do: DateTime.to_iso8601(dt)
  defp to_iso8601(_), do: nil
end
