defmodule AvatarBackend.BatchesWebhookTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.{Batches, Events}
  alias AvatarBackend.Batches.Webhook

  setup do
    original_sender = Application.get_env(:avatar_backend, :batch_webhook_sender)
    original_secret = Application.get_env(:avatar_backend, :batch_webhook_secret)

    reset_batch_system()
    Application.put_env(:avatar_backend, :job_queue_test_pid, self())

    on_exit(fn ->
      restore_env(:batch_webhook_sender, original_sender)
      restore_env(:batch_webhook_secret, original_secret)
      Application.delete_env(:avatar_backend, :job_queue_test_pid)
    end)

    :ok
  end

  test "sign_headers adds x-avatar-signature when secret is configured" do
    Application.put_env(:avatar_backend, :batch_webhook_secret, "test-secret")

    headers = Webhook.sign_headers("{}")
    signature = List.keyfind(headers, "x-avatar-signature", 0)

    assert {"x-avatar-signature", value} = signature
    assert String.starts_with?(value, "t=")
    assert String.contains?(value, ",v1=")
  end

  test "build_body wraps event and batch payload" do
    body = Webhook.build_body("batch_completed", %{"id" => "batch_1", "status" => "completed"})
    decoded = Jason.decode!(body)

    assert decoded["event"] == "batch_completed"
    assert decoded["batch"]["id"] == "batch_1"
    assert is_binary(decoded["timestamp"])
  end

  test "rejects non-https webhook URLs" do
    uid = "user-#{System.unique_integer([:positive])}"

    assert {:error, :invalid_webhook_url} =
             Batches.create_batch(uid, [%{"prompt" => "a"}], %{webhook_url: "http://insecure.example/hook"})
  end

  test "delivers webhook when batch completes" do
    webhook_url = "https://hooks.example.com/batch-done"
    uid = "user-#{System.unique_integer([:positive])}"
    test_pid = self()

    Application.put_env(:avatar_backend, :batch_webhook_sender, fn url, body, _headers ->
      send(test_pid, {:webhook, url, body})
      :ok
    end)

    {:ok, batch} = Batches.create_batch(uid, [%{"prompt" => "a"}], %{webhook_url: webhook_url})

    assert_receive {:job_queued, %AvatarBackend.Batches.AvatarJob{id: job_id, user_id: ^uid}}, 1_000
    Batches.report(job_id, :completed, %{"imageUrl" => "https://img/#{job_id}.png"})

    assert_receive {:webhook, ^webhook_url, body}, 1_000
    decoded = Jason.decode!(body)
    assert decoded["event"] == "batch_completed"
    assert decoded["batch"]["id"] == batch.id
    assert decoded["batch"]["status"] == "completed"
  end

  test "broadcasts collection_tier_completed when every edit in a tier finishes" do
    uid = "user-#{System.unique_integer([:positive])}"
    Events.subscribe(Events.user_topic(uid))

    {:ok, batch} =
      Batches.create_programmatic_batch(uid, %{
        "promptTemplate" => "{{subject}} avatar",
        "variables" => %{"subject" => ["founder"]},
        "collectionTiers" => [
          %{"tier" => 1, "styleEdits" => [%{"id" => "neon", "prompt" => "Neon finish"}]}
        ]
      })

    jobs = Batches.list_jobs(batch.id)
    base = Enum.find(jobs, &(&1.kind == :base))
    edit = Enum.find(jobs, &(&1.kind == :edit))

    Batches.report(base.id, :completed, %{"imageUrl" => "https://img/base.png"})
    Batches.report(edit.id, :completed, %{"imageUrl" => "https://img/neon.png"})

    assert_receive %Phoenix.Socket.Broadcast{event: "collection_tier_completed", payload: payload}, 1_000
    assert payload["tier"] == 1
    assert payload["completed"] == 1
    assert payload["batchId"] == batch.id
    assert payload["collectionMetrics"]["totalEdits"] == 1
  end

  defp restore_env(key, value) do
    if value == nil do
      Application.delete_env(:avatar_backend, key)
    else
      Application.put_env(:avatar_backend, key, value)
    end
  end

  defp reset_batch_system do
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
  end
end
