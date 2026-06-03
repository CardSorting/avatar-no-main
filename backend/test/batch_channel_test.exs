defmodule AvatarBackendWeb.BatchChannelTest do
  use AvatarBackendWeb.ChannelCase, async: false

  alias AvatarBackend.{Batches, Events}
  alias AvatarBackend.Batches.AvatarJob
  alias AvatarBackendWeb.UserSocket

  setup do
    uid = "owner-#{System.unique_integer([:positive])}"
    {:ok, socket} = connect(UserSocket, %{"token" => "valid:#{uid}"})
    {:ok, batch} = Batches.create_batch(uid, [%{"prompt" => "a"}])
    %{socket: socket, uid: uid, batch: batch}
  end

  test "owner can join their batch topic", %{socket: socket, batch: batch} do
    assert {:ok, _reply, _socket} = subscribe_and_join(socket, "batch:#{batch.id}", %{})
  end

  test "rejects joining a batch the user does not own", %{socket: socket} do
    {:ok, other} = Batches.create_batch("someone-else", [%{"prompt" => "a"}])
    assert {:error, %{reason: "unauthorized"}} = subscribe_and_join(socket, "batch:#{other.id}", %{})
  end

  test "forwards batch events to the joined client", %{socket: socket, batch: batch} do
    {:ok, _reply, _socket} = subscribe_and_join(socket, "batch:#{batch.id}", %{})

    Events.broadcast(Events.batch_topic(batch.id), "batch_progress", %{"completedJobs" => 1})
    assert_push "batch_progress", %{"completedJobs" => 1}
  end

  test "forwards avatar job metadata including styleTier", %{socket: socket, uid: uid} do
    {:ok, batch} =
      Batches.create_programmatic_batch(uid, %{
        "promptTemplate" => "{{subject}} avatar",
        "variables" => %{"subject" => ["founder"]},
        "collectionTiers" => [
          %{"tier" => 1, "styleEdits" => [%{"id" => "neon", "prompt" => "Neon finish"}]},
          %{
            "tier" => 2,
            "parentTier" => 1,
            "styleEdits" => [%{"id" => "light", "prompt" => "Lighting shift"}]
          }
        ]
      })

    {:ok, _reply, _socket} = subscribe_and_join(socket, "batch:#{batch.id}", %{})

    tier2 =
      batch.id
      |> Batches.list_jobs()
      |> Enum.find(&(&1.style_id == "t2_light__t1_neon"))

    parent_id = tier2.parent_job_id

    Events.broadcast(
      Events.batch_topic(batch.id),
      "avatar_completed",
      tier2 |> Map.put(:status, :completed) |> Map.put(:image_url, "https://img/light.png") |> AvatarJob.to_map()
    )

    assert_push "avatar_completed", %{
      "styleTier" => 2,
      "styleId" => "t2_light__t1_neon",
      "parentJobId" => parent_id
    }
  end
end
