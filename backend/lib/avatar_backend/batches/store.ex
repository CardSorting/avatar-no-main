defmodule AvatarBackend.Batches.Store do
  @moduledoc """
  Persistence behaviour for batches and jobs.

  The store is the durable projection of orchestration state (read model the
  frontend can also query). Phoenix keeps live scheduling/concurrency state in
  memory; the store does not make scheduling decisions.

  Implementations: `Store.InMemory` (dev/test) and `Store.Firestore` (prod).
  """
  alias AvatarBackend.Batches.{AvatarJob, Batch}

  @callback create_batch(Batch.t(), [AvatarJob.t()]) :: :ok | {:error, term()}
  @callback get_batch(batch_id :: String.t()) :: {:ok, Batch.t()} | :error
  @callback get_job(job_id :: String.t()) :: {:ok, AvatarJob.t()} | :error
  @callback list_recoverable_batches() :: [Batch.t()]
  @callback list_jobs(batch_id :: String.t()) :: [AvatarJob.t()]
  @callback update_batch(batch_id :: String.t(), attrs :: map()) ::
              {:ok, Batch.t()} | {:error, term()}
  @callback update_job(job_id :: String.t(), attrs :: map()) ::
              {:ok, AvatarJob.t()} | {:error, term()}
end
