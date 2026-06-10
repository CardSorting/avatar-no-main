defmodule AvatarBackendWeb.JobCallbackControllerTest do
  use AvatarBackendWeb.ConnCase, async: false

  alias AvatarBackend.{Batches, Events}

  defp json(conn) do
    put_req_header(conn, "content-type", "application/json")
  end

  setup do
    if Process.whereis(AvatarBackend.Batches.OrchestratorSupervisor) do
      AvatarBackend.Batches.OrchestratorSupervisor
      |> DynamicSupervisor.which_children()
      |> Enum.each(fn
        {_, pid, _, _} when is_pid(pid) ->
          DynamicSupervisor.terminate_child(AvatarBackend.Batches.OrchestratorSupervisor, pid)

        _child ->
          :ok
      end)
    end

    if Process.whereis(AvatarBackend.Batches.Scheduler) do
      AvatarBackend.Batches.Scheduler.reset()
    end

    if Process.whereis(AvatarBackend.Batches.JobQueue) do
      AvatarBackend.Batches.JobQueue.reset()
    end

    if Process.whereis(AvatarBackend.Batches.Store.InMemory) do
      AvatarBackend.Batches.Store.InMemory.reset()
    end

    Application.put_env(:avatar_backend, :job_queue_test_pid, self())
    on_exit(fn -> Application.delete_env(:avatar_backend, :job_queue_test_pid) end)
    :ok
  end

  defp create_job do
    uid = "u-#{System.unique_integer([:positive])}"
    {:ok, batch} = Batches.create_batch(uid, [%{"prompt" => "a"}])

    assert_receive {:job_queued, %{user_id: ^uid, batch_id: batch_id} = job}
                   when batch_id == batch.id,
                   1_000

    {uid, batch, job}
  end

  test "completed callback updates batch state and broadcasts", %{conn: conn} do
    {uid, batch, job} = create_job()
    Events.subscribe(Events.batch_topic(batch.id))

    conn =
      conn
      |> json()
      |> post(
        "/api/internal/jobs/#{job.id}/completed",
        Jason.encode!(%{"imageUrl" => "https://img/x.png"})
      )

    assert json_response(conn, 200)["ok"] == true
    assert_receive %Phoenix.Socket.Broadcast{event: "avatar_completed"}, 1_000
    assert_receive %Phoenix.Socket.Broadcast{event: "batch_completed"}, 1_000

    assert {:ok, b} = Batches.get_batch(batch.id)
    assert b.user_id == uid
    assert b.completed_jobs == 1
  end

  test "unknown job returns 404", %{conn: conn} do
    conn =
      conn
      |> json()
      |> post("/api/internal/jobs/job_missing/failed", Jason.encode!(%{"error" => "x"}))

    assert json_response(conn, 404)["error"] == "Unknown job"
  end
end
