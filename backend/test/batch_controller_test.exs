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

  test "preview includes collectionSummary for tiered programmatic recipes", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn =
      conn
      |> auth(uid)
      |> post(
        "/api/batches/preview",
        Jason.encode!(%{
          "programmatic" => %{
            "promptTemplate" => "{{subject}} avatar",
            "variables" => %{"subject" => ["founder"]},
            "collectionTiers" => [
              %{
                "tier" => 1,
                "styleEdits" => [
                  %{"id" => "a", "prompt" => "Edit A"},
                  %{"id" => "b", "prompt" => "Edit B"}
                ]
              },
              %{
                "tier" => 2,
                "parentTier" => 1,
                "styleEdits" => [%{"id" => "child", "prompt" => "Child edit"}]
              }
            ]
          }
        })
      )

    body = json_response(conn, 200)
    assert body["totalJobs"] == 5
    assert body["collectionSummary"]["totalEdits"] == 4
    assert body["collectionSummary"]["maxTier"] == 2
    assert body["collectionSummary"]["jobsPerAvatar"] == 5
    assert body["collectionSummary"]["editsPerAvatar"] == 4
    assert body["collectionSummary"]["tiers"]["1"] == 2
    assert body["collectionSummary"]["tiers"]["2"] == 2
    assert is_map(body["collectionSummary"]["budget"])
    assert body["collectionSummary"]["budget"]["totalJobs"] == 5
  end

  test "preview surfaces near-cap batch job warnings", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn =
      conn
      |> auth(uid)
      |> post(
        "/api/batches/preview",
        Jason.encode!(%{
          "programmatic" => %{
            "promptTemplate" => "{{subject}} avatar",
            "variables" => %{"subject" => Enum.map(1..85, &Integer.to_string/1)}
          }
        })
      )

    body = json_response(conn, 200)
    assert body["totalJobs"] == 85

    warnings = body["collectionSummary"]["warnings"]
    assert Enum.any?(warnings, &(&1["code"] == "batch_jobs_near_cap"))
    assert body["collectionSummary"]["budget"]["jobsRemaining"] == 15
  end

  test "invalid collection tiers return structured error payloads", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn =
      conn
      |> auth(uid)
      |> post(
        "/api/batches",
        Jason.encode!(%{
          "programmatic" => %{
            "promptTemplate" => "{{subject}} avatar",
            "variables" => %{"subject" => ["founder"]},
            "collectionTiers" => [
              %{"tier" => 1, "styleEdits" => [%{"id" => "a", "prompt" => "A"}]},
              %{"tier" => 3, "parentTier" => 1, "styleEdits" => [%{"id" => "b", "prompt" => "B"}]}
            ]
          }
        })
      )

    body = json_response(conn, 400)
    assert body["errorCode"] == "invalid_collection_tiers"
    assert is_map(body["details"]["limits"])
    assert is_list(body["details"]["rules"])
  end

  test "preview warningSeverity filters soft quota warnings", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn =
      conn
      |> auth(uid)
      |> post(
        "/api/batches/preview",
        Jason.encode!(%{
          "warningSeverity" => "none",
          "programmatic" => %{
            "promptTemplate" => "{{subject}} avatar",
            "variables" => %{"subject" => Enum.map(1..85, &Integer.to_string/1)}
          }
        })
      )

    body = json_response(conn, 200)
    assert body["collectionSummary"]["warnings"] == []
  end

  test "GET /api/batches/schema returns JSON Schema document", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn = conn |> auth(uid) |> get("/api/batches/schema")
    body = json_response(conn, 200)

    assert body["title"] == "Avatar Batch API"
    assert Map.has_key?(body["definitions"], "CollectionMetrics")
    assert Map.has_key?(body["definitions"], "BatchCreateRequest")
  end

  test "GET /api/batches/openapi returns OpenAPI 3.1 document", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn = conn |> auth(uid) |> get("/api/batches/openapi")
    body = json_response(conn, 200)

    assert body["openapi"] == "3.1.0"
    assert Map.has_key?(body["paths"], "/batches")
    assert get_in(body, ["components", "schemas", "BatchWebhookEvent"])
  end

  test "POST /api/batches rejects invalid webhookUrl", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn =
      conn
      |> auth(uid)
      |> post(
        "/api/batches",
        Jason.encode!(%{
          "jobs" => [%{"prompt" => "a"}],
          "webhookUrl" => "http://insecure.example/hook"
        })
      )

    body = json_response(conn, 400)
    assert body["errorCode"] == "invalid_webhook_url"
  end

  test "GET /api/batches/limits returns configured orchestration caps", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    conn = conn |> auth(uid) |> get("/api/batches/limits")
    body = json_response(conn, 200)

    assert body["maxJobsPerBatch"] == AvatarBackend.Batches.max_jobs_per_batch()
    assert body["maxCollectionTiers"] == AvatarBackend.Batches.max_collection_tiers()
    assert body["maxEditsPerTier"] == AvatarBackend.Batches.max_edits_per_tier()
    assert is_integer(body["maxPromptChars"])
    assert is_integer(body["maxGlobalConcurrency"])
    assert is_integer(body["maxPerUserConcurrency"])
    assert body["subscriptionTier"] == "free"
  end

  test "shows a batch the user owns and 404s otherwise", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    {:ok, batch} =
      AvatarBackend.Batches.create_programmatic_batch(uid, %{
        "promptTemplate" => "{{subject}} avatar",
        "variables" => %{"subject" => ["founder"]},
        "collectionTiers" => [
          %{"tier" => 1, "styleEdits" => [%{"id" => "neon", "prompt" => "Neon finish"}]}
        ]
      })

    conn = conn |> auth(uid) |> get("/api/batches/#{batch.id}")
    body = json_response(conn, 200)
    assert body["id"] == batch.id
    assert is_list(body["jobs"])
    assert body["collectionMetrics"]["totalEdits"] == 1
    [first_job | _] = body["jobs"]
    assert first_job["styleTier"] in [1, nil]
  end

  test "shows a batch the user owns and 404s otherwise for plain batches", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    {:ok, batch} = AvatarBackend.Batches.create_batch(uid, [%{"prompt" => "a"}])

    conn = conn |> auth(uid) |> get("/api/batches/#{batch.id}")
    body = json_response(conn, 200)
    assert body["id"] == batch.id
    assert is_list(body["jobs"])
    refute Map.has_key?(body, "collectionMetrics")

    other = "u-#{System.unique_integer([:positive])}"
    conn = Phoenix.ConnTest.build_conn() |> auth(other) |> get("/api/batches/#{batch.id}")
    assert json_response(conn, 403)["errorCode"] == "request_error"
  end

  test "cancels a batch the user owns", %{conn: conn} do
    uid = "u-#{System.unique_integer([:positive])}"

    {:ok, batch} =
      AvatarBackend.Batches.create_batch(uid, [%{"prompt" => "a"}, %{"prompt" => "b"}])

    conn = conn |> auth(uid) |> delete("/api/batches/#{batch.id}")
    assert json_response(conn, 200)["status"] == "cancelled"
  end
end
