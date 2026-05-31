defmodule AvatarBackendWeb.JobCallbackController do
  @moduledoc """
  Internal endpoints workers call to report job results. Authenticated by the
  `WorkerAuth` plug (shared secret). Workers only report status — they never talk
  to the UI directly; Phoenix is the single source of orchestration truth.
  """
  use Phoenix.Controller, formats: [:json]

  alias AvatarBackend.Batches

  def started(conn, %{"id" => job_id}), do: report(conn, job_id, :started, %{})
  def completed(conn, %{"id" => job_id} = params), do: report(conn, job_id, :completed, params)
  def failed(conn, %{"id" => job_id} = params), do: report(conn, job_id, :failed, params)

  defp report(conn, job_id, event, params) do
    case Batches.report(job_id, event, params) do
      {:error, :unknown_job} -> conn |> put_status(404) |> json(%{"error" => "Unknown job"})
      _ -> json(conn, %{"ok" => true})
    end
  end
end
