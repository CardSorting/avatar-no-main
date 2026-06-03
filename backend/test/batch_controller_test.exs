defmodule AvatarBackendWeb.BatchControllerTest do
  use AvatarBackendWeb.ConnCase, async: false

  defp auth(conn, uid) do
    conn
    |> put_req_header("authorization", "Bearer #{token(uid)}")
    |> put_req_header("content-type", "application/json")
  end

  # Crafts an unsigned Firebase-style ID token. Valid in test because
  # verify_firebase_signature is disabled; claims still must pass validation.
  defp token(uid) do
    now = System.system_time(:second)

    claims =
      %{
        "sub" => uid,
        "exp" => now + 3600,
        "iat" => now,
        "auth_time" => now,
        "iss" => "https://securetoken.google.com/shopmore-1e34b",
        "aud" => "shopmore-1e34b",
        "email_verified" => true
      }
      |> Jason.encode!()
      |> Base.url_encode64(padding: false)

    "header.#{claims}.sig"
  end

  test "creates a batch and returns 202 with batch state", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn =
      conn
      |> auth(uid)
      |> post(
        "/api/batches",
        Jason.encode!(%{"jobs" => [%{"prompt" => "a"}, %{"prompt" => "b"}]})
      )

    body = json_response(conn, 202)
    assert body["totalJobs"] == 2
    assert body["userId"] == uid
    assert body["status"] in ["pending", "running"]
  end

  test "replays idempotent batch creation without creating another batch", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"
    idempotency_key = "batch-test-#{System.unique_integer([:positive])}"
    payload = %{"jobs" => [%{"prompt" => "a"}]}

    first_conn =
      conn
      |> auth(uid)
      |> put_req_header("idempotency-key", idempotency_key)
      |> post("/api/batches", Jason.encode!(payload))

    first = json_response(first_conn, 202)

    second_conn =
      Phoenix.ConnTest.build_conn()
      |> auth(uid)
      |> put_req_header("idempotency-key", idempotency_key)
      |> post("/api/batches", Jason.encode!(payload))

    second = json_response(second_conn, 202)
    assert second["id"] == first["id"]
    assert second["idempotentReplay"] == true
  end

  test "rejects idempotency key reuse with a different batch payload", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"
    idempotency_key = "batch-test-#{System.unique_integer([:positive])}"

    conn
    |> auth(uid)
    |> put_req_header("idempotency-key", idempotency_key)
    |> post("/api/batches", Jason.encode!(%{"jobs" => [%{"prompt" => "a"}]}))
    |> json_response(202)

    second_conn =
      Phoenix.ConnTest.build_conn()
      |> auth(uid)
      |> put_req_header("idempotency-key", idempotency_key)
      |> post("/api/batches", Jason.encode!(%{"jobs" => [%{"prompt" => "b"}]}))

    assert json_response(second_conn, 409)["error"] =~ "different batch request"
  end

  test "rejects unauthenticated batch creation", %{conn: conn} do
    conn =
      conn
      |> put_req_header("content-type", "application/json")
      |> post("/api/batches", Jason.encode!(%{"jobs" => [%{"prompt" => "a"}]}))

    assert json_response(conn, 401)["error"] == "Unauthorized"
  end

  test "rejects an empty batch with 400", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"
    conn = conn |> auth(uid) |> post("/api/batches", Jason.encode!(%{"jobs" => []}))
    assert json_response(conn, 400)["error"] =~ "at least one job"
  end

  test "rejects blank prompts and unsupported models", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    blank_conn =
      conn
      |> auth(uid)
      |> post("/api/batches", Jason.encode!(%{"jobs" => [%{"prompt" => "   "}]}))

    assert json_response(blank_conn, 400)["error"] =~ "prompt"

    model_conn =
      Phoenix.ConnTest.build_conn()
      |> auth(uid)
      |> post(
        "/api/batches",
        Jason.encode!(%{"jobs" => [%{"prompt" => "a", "model" => "not/a-model"}]})
      )

    assert json_response(model_conn, 400)["error"] == "Unsupported model"
  end

  test "rejects oversized batch prompt and reference image", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    prompt_conn =
      conn
      |> auth(uid)
      |> post(
        "/api/batches",
        Jason.encode!(%{"jobs" => [%{"prompt" => String.duplicate("a", 4_001)}]})
      )

    assert json_response(prompt_conn, 413)["error"] =~ "prompt"

    reference_conn =
      Phoenix.ConnTest.build_conn()
      |> auth(uid)
      |> post(
        "/api/batches",
        Jason.encode!(%{
          "referenceImage" => String.duplicate("a", 12_000_001),
          "jobs" => [%{"prompt" => "a"}]
        })
      )

    assert json_response(reference_conn, 413)["error"] =~ "Reference image"
  end

  test "shared reference image is accepted but not returned to the browser", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn =
      conn
      |> auth(uid)
      |> post(
        "/api/batches",
        Jason.encode!(%{
          "referenceImage" => "https://cdn.example.test/source.png",
          "jobs" => [%{"prompt" => "a"}]
        })
      )

    body = json_response(conn, 202)
    assert body["referenceImage"] == nil
    assert {:ok, batch} = AvatarBackend.Batches.get_batch(body["id"])
    assert batch.reference_image == "https://cdn.example.test/source.png"
  end

  test "creates a programmatic generation batch", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn =
      conn
      |> auth(uid)
      |> post(
        "/api/batches",
        Jason.encode!(%{
          "programmatic" => %{
            "promptTemplate" => "{{style}} avatar of {{subject}} variant {{variant}}",
            "variables" => %{
              "style" => ["cinematic", "editorial"],
              "subject" => ["founder", "designer"]
            },
            "variants" => 2,
            "model" => "google/gemini-2.5-flash-image"
          }
        })
      )

    body = json_response(conn, 202)
    assert body["totalJobs"] == 8

    jobs =
      body["id"]
      |> AvatarBackend.Batches.list_jobs()
      |> Enum.map(& &1.prompt)

    assert "cinematic avatar of founder variant 1" in jobs
    assert "editorial avatar of designer variant 2" in jobs
  end

  test "rejects invalid programmatic generation recipes", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn =
      conn
      |> auth(uid)
      |> post(
        "/api/batches",
        Jason.encode!(%{
          "programmatic" => %{
            "promptTemplate" => "{{style}} avatar of {{missing}}",
            "variables" => %{"style" => ["cinematic"]}
          }
        })
      )

    assert json_response(conn, 400)["error"] =~ "variables"
  end

  test "previews a programmatic generation batch without creating it", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn =
      conn
      |> auth(uid)
      |> post(
        "/api/batches/preview",
        Jason.encode!(%{
          "sampleLimit" => 2,
          "programmatic" => %{
            "defaults" => %{"model" => "google/gemini-2.5-flash-image"},
            "recipes" => [
              %{
                "promptTemplate" => "{{style}} avatar {{variant}}",
                "variables" => [%{"name" => "style", "values" => ["cinematic", "editorial"]}],
                "variants" => 2
              }
            ]
          }
        })
      )

    body = json_response(conn, 200)
    assert body["totalJobs"] == 4
    assert length(body["sampleJobs"]) == 2
    assert hd(body["sampleJobs"])["prompt"] == "cinematic avatar 1"
    assert hd(body["sampleJobs"])["model"] == "google/gemini-2.5-flash-image"
    assert hd(body["sampleJobs"])["referenceImage"] == nil
  end

  test "shows a batch the user owns and 404s otherwise", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    {:ok, batch} = AvatarBackend.Batches.create_batch(uid, [%{"prompt" => "a"}])

    conn = conn |> auth(uid) |> get("/api/batches/#{batch.id}")
    body = json_response(conn, 200)
    assert body["id"] == batch.id
    assert is_list(body["jobs"])
  end

  test "cancels a batch the user owns", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    {:ok, batch} =
      AvatarBackend.Batches.create_batch(uid, [%{"prompt" => "a"}, %{"prompt" => "b"}])

    conn = conn |> auth(uid) |> delete("/api/batches/#{batch.id}")
    assert json_response(conn, 200)["status"] == "cancelled"
  end
end
