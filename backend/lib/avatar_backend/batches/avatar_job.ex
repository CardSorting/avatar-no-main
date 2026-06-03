defmodule AvatarBackend.Batches.AvatarJob do
  @moduledoc "A single avatar generation unit within a batch."

  @type status :: :waiting | :pending | :dispatched | :running | :completed | :failed | :cancelled
  @type kind :: :base | :edit

  @type t :: %__MODULE__{
          id: String.t(),
          batch_id: String.t(),
          user_id: String.t(),
          status: status(),
          kind: kind(),
          prompt: String.t(),
          model: String.t() | nil,
          reference_image: String.t() | nil,
          image_url: String.t() | nil,
          error: String.t() | nil,
          task_name: String.t() | nil,
          parent_job_id: String.t() | nil,
          collection_id: String.t() | nil,
          style_id: String.t() | nil,
          style_tier: pos_integer() | nil,
          gacha_tier: String.t() | nil,
          attempts: non_neg_integer(),
          created_at: DateTime.t(),
          updated_at: DateTime.t()
        }

  @enforce_keys [:id, :batch_id, :user_id, :prompt]
  defstruct id: nil,
            batch_id: nil,
            user_id: nil,
            status: :pending,
            kind: :base,
            prompt: nil,
            model: nil,
            reference_image: nil,
            image_url: nil,
            error: nil,
            task_name: nil,
            parent_job_id: nil,
            collection_id: nil,
            style_id: nil,
            style_tier: nil,
            gacha_tier: nil,
            attempts: 0,
            created_at: nil,
            updated_at: nil

  @terminal [:completed, :failed, :cancelled]

  @doc "True when the job has reached a terminal state."
  def terminal?(%__MODULE__{status: status}), do: status in @terminal

  @doc "True when the job occupies a concurrency slot (in flight)."
  def in_flight?(%__MODULE__{status: status}), do: status in [:dispatched, :running]

  @doc "Serializable map for PubSub payloads and JSON responses."
  def to_map(%__MODULE__{} = job) do
    %{
      "id" => job.id,
      "batchId" => job.batch_id,
      "status" => Atom.to_string(job.status),
      "kind" => Atom.to_string(job.kind),
      "prompt" => job.prompt,
      "model" => job.model,
      "referenceImage" => nil,
      "imageUrl" => job.image_url,
      "error" => job.error,
      "parentJobId" => job.parent_job_id,
      "collectionId" => job.collection_id,
      "styleId" => job.style_id,
      "styleTier" => job.style_tier,
      "gachaTier" => job.gacha_tier,
      "attempts" => job.attempts
    }
  end
end
