# Creates a style-edit collection batch, waits for the local queue to finish,
# and writes images + manifest to ../collection.
#
# Usage (from repo root):
#   npm run test:collection
#   cd backend && mix run ../scripts/collection-test.exs
#
# Requires OPENROUTER_API_KEY in .env or the environment.

defmodule CollectionRecipes do
  def recipe_to_prompt(id, recipe) do
    lines =
      [
        "Transform this portrait into #{id} PFP style. Preserve face identity, bone structure, and pose from the base image.",
        section("Background", recipe["background"]),
        section("Costume", recipe["costume_visible_region_only"]),
        section("Accessories", recipe["accessories"]),
        section("VFX", recipe["vfx_sfx"]),
        section("Additional elements", recipe["additional_elements"]),
        section("Facial expression", recipe["facial_expression"])
      ]
      |> Enum.reject(&is_nil/1)

    Enum.join(lines, " ")
  end

  defp section(_label, nil), do: nil
  defp section(label, %{"description" => description}), do: "#{label}: #{description}"

  defp section(label, map) when is_map(map) do
    parts =
      map
      |> Enum.flat_map(fn
        {_key, %{"description" => description}} when is_binary(description) -> [description]
        {_key, value} when is_binary(value) -> [value]
        _ -> []
      end)

    if parts == [], do: nil, else: "#{label}: #{Enum.join(parts, ", ")}"
  end
end

defmodule CollectionTestRunner do
  alias AvatarBackend.Batches
  alias AvatarBackend.Batches.{AvatarJob, Batch}
  alias AvatarBackend.HttpClient

  @root_dir Path.expand("..", __DIR__)
  @collection_dir Path.join(@root_dir, "collection")
  @env_path Path.join(@root_dir, ".env")
  @recipes_path Path.join(@root_dir, "scripts/collection-recipes.json")

  @mock_png "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

  def run do
    load_env(@env_path)

    mock? = System.get_env("COLLECTION_TEST_MOCK") in ["1", "true", "yes"]

    unless mock? or present?(System.get_env("OPENROUTER_API_KEY")) do
      IO.puts(:stderr, "OPENROUTER_API_KEY is required (or set COLLECTION_TEST_MOCK=1).")
      System.halt(1)
    end

    if mock? do
      IO.puts("[collection-test] mock mode — completing jobs without OpenRouter")
      Application.put_env(:avatar_backend, :job_queue_manual_mode, true)
    end

    uid = System.get_env("AVATAR_USER_ID") || "local"
    timeout_ms = String.to_integer(System.get_env("COLLECTION_TEST_TIMEOUT_MS") || "600000")

    IO.puts("[collection-test] output -> #{@collection_dir}")

    spec = collection_spec()
    category = Map.get(spec, "categoryName") || Map.get(spec, "category") || "default"
    IO.puts("[collection-test] category -> #{category}")

    case Batches.create_batch(uid, [spec]) do
      {:ok, %Batch{} = batch} ->
        IO.puts("[collection-test] batch #{batch.id} (#{batch.total_jobs} jobs)")
        if mock?, do: complete_jobs_mock(batch.id)
        finish(batch, timeout_ms)

      {:error, reason} ->
        IO.puts(:stderr, "Failed to create batch: #{inspect(reason)}")
        System.halt(1)
    end
  end

  defp finish(%Batch{id: batch_id}, timeout_ms) do
    case wait_for_batch(batch_id, timeout_ms) do
      {:ok, finished_batch} ->
        jobs = Batches.list_jobs(batch_id)
        {manifest_path, manifest} = save_collection(finished_batch, jobs)
        print_summary(finished_batch, manifest_path, manifest)

      {:error, :timeout} ->
        IO.puts(:stderr, "Timed out waiting for batch #{batch_id}")
        System.halt(1)
    end
  end

  defp complete_jobs_mock(batch_id) do
    jobs =
      batch_id
      |> Batches.list_jobs()
      |> Enum.sort_by(fn job -> {job.kind != :base, job.style_tier || 0, job.id} end)

    Enum.each(jobs, fn job ->
      if job.status in [:waiting, :pending, :dispatched] do
        Batches.report(job.id, :started, %{})
        Batches.report(job.id, :completed, %{"imageUrl" => @mock_png})
      end
    end)
  end

  defp collection_spec do
    recipes = load_recipes()
    [spec | _] = build_specs(recipes)
    spec
  end

  defp load_recipes do
    if File.exists?(@recipes_path) do
      @recipes_path |> File.read!() |> Jason.decode!()
    else
      %{"basePrompt" => default_base_prompt(), "styleEdits" => default_style_edits()}
    end
  end

  defp build_specs(recipes) do
    category_id = resolve_category_id(recipes)

    cond do
      is_list(Map.get(recipes, "categories")) and category_id == "all" ->
        Enum.map(recipes["categories"], &build_category_spec(recipes, &1))

      is_list(Map.get(recipes, "categories")) and is_binary(category_id) ->
        case Enum.find(recipes["categories"], &(&1["id"] == category_id)) do
          nil -> raise "Unknown collection category: #{category_id}"
          category -> [build_category_spec(recipes, category)]
        end

      true ->
        [
          %{
            "prompt" => System.get_env("COLLECTION_BASE_PROMPT") || recipes["basePrompt"],
            "model" =>
              System.get_env("BATCH_MODEL") || recipes["model"] || "google/gemini-2.5-flash-image",
            "styleEdits" => build_style_edits(recipes["styleEdits"] || [])
          }
        ]
    end
  end

  defp resolve_category_id(recipes) do
    case System.get_env("COLLECTION_CATEGORY") do
      nil ->
        case Map.get(recipes, "categories", []) do
          [%{"id" => id} | _] -> id
          _ -> nil
        end

      category ->
        category
    end
  end

  defp build_category_spec(recipes, category) do
    spec = %{
      "prompt" =>
        System.get_env("COLLECTION_BASE_PROMPT") || category["basePrompt"] || recipes["basePrompt"],
      "model" =>
        System.get_env("BATCH_MODEL") || recipes["model"] || "google/gemini-2.5-flash-image",
      "category" => category["id"],
      "categoryName" => category["name"]
    }

    case Map.get(category, "collectionTiers") do
      tiers when is_list(tiers) and tiers != [] ->
        Map.put(spec, "collectionTiers", Enum.map(tiers, &normalize_tier/1))

      _ ->
        Map.put(spec, "styleEdits", build_style_edits(category["styleEdits"] || []))
    end
  end

  defp normalize_tier(tier) do
    tier
    |> Map.put("styleEdits", build_style_edits(Map.get(tier, "styleEdits", [])))
    |> Enum.reject(fn {_key, value} -> is_nil(value) end)
    |> Map.new()
  end

  defp build_style_edits(edits) when is_list(edits) do
    Enum.map(edits, fn
      %{"id" => id, "prompt" => prompt} when is_binary(prompt) ->
        %{"id" => id, "prompt" => prompt}

      %{"id" => id, "recipe" => recipe} when is_map(recipe) ->
        %{"id" => id, "prompt" => CollectionRecipes.recipe_to_prompt(id, recipe)}

      %{"id" => id} ->
        %{"id" => id, "prompt" => "Apply #{id} styling while preserving face identity and pose"}
    end)
  end

  defp build_style_edits(_), do: default_style_edits()

  defp default_base_prompt do
    "A close-up portrait of a futuristic cyberpunk character, neon lighting, detailed digital art style"
  end

  defp default_style_edits do
    [
      %{"id" => "pfp_neon_arcade_runner", "recipe" => %{}},
      %{"id" => "pfp_crimson_samurai", "recipe" => %{}}
    ]
    |> build_style_edits()
  end

  defp wait_for_batch(batch_id, timeout_ms) do
    deadline = System.monotonic_time(:millisecond) + timeout_ms
    poll(batch_id, deadline)
  end

  defp poll(batch_id, deadline) do
    case Batches.get_batch(batch_id) do
      {:ok, %Batch{} = batch} ->
        progress = Batch.progress(batch)

        IO.write(
          "\r[collection-test] #{batch.status} #{trunc(progress * 100)}% (#{batch.completed_jobs}/#{batch.total_jobs} done, #{batch.failed_jobs} failed)"
        )

        cond do
          Batch.finished?(batch) ->
            IO.puts("")
            {:ok, batch}

          System.monotonic_time(:millisecond) >= deadline ->
            IO.puts("")
            {:error, :timeout}

          true ->
            Process.sleep(1_000)
            poll(batch_id, deadline)
        end

      :error ->
        Process.sleep(1_000)
        poll(batch_id, deadline)
    end
  end

  defp save_collection(batch, jobs) do
    File.mkdir_p!(@collection_dir)

    saved_files =
      jobs
      |> Enum.map(fn job ->
        filename = job_filename(job)
        {filename, save_job_file(job, filename)}
      end)
      |> Map.new()

    base = Enum.find(jobs, &(&1.kind == :base))

    manifest = %{
      "batchId" => batch.id,
      "collectionId" => base && base.collection_id,
      "status" => Atom.to_string(batch.status),
      "totalJobs" => batch.total_jobs,
      "completedJobs" => batch.completed_jobs,
      "failedJobs" => batch.failed_jobs,
      "outputDir" => @collection_dir,
      "createdAt" => DateTime.to_iso8601(batch.created_at || DateTime.utc_now()),
      "jobs" =>
        Enum.map(jobs, fn job ->
          file = job_filename(job)

          %{
            "id" => job.id,
            "kind" => Atom.to_string(job.kind),
            "styleId" => job.style_id,
            "parentJobId" => job.parent_job_id,
            "status" => Atom.to_string(job.status),
            "prompt" => job.prompt,
            "imageFile" => if(job.status == :completed, do: file),
            "imageUrl" => job.image_url,
            "error" => job.error
          }
        end),
      "files" => saved_files
    }

    manifest_path = Path.join(@collection_dir, "manifest.json")
    File.write!(manifest_path, Jason.encode!(manifest, pretty: true))

    if File.exists?(@recipes_path) do
      File.cp!(@recipes_path, Path.join(@collection_dir, "recipes.json"))
    end

    {manifest_path, manifest}
  end

  defp save_job_file(%AvatarJob{status: :completed, image_url: url}, filename)
       when is_binary(url) and url != "" do
    path = Path.join(@collection_dir, filename)
    bytes = fetch_image_bytes(url)
    File.write!(path, bytes)
    %{"status" => "completed", "path" => filename, "bytes" => byte_size(bytes)}
  end

  defp save_job_file(%AvatarJob{status: :failed, error: error}, filename) do
    %{"status" => "failed", "error" => error, "path" => filename}
  end

  defp save_job_file(%AvatarJob{status: status}, filename) do
    %{"status" => Atom.to_string(status), "path" => filename}
  end

  defp job_filename(%AvatarJob{kind: :base}), do: "base.png"
  defp job_filename(%AvatarJob{kind: :edit, style_id: style_id}) when is_binary(style_id), do: "#{style_id}.png"
  defp job_filename(%AvatarJob{id: id}), do: "#{id}.png"

  defp fetch_image_bytes("data:" <> rest) do
    case String.split(rest, ",", parts: 2) do
      [_meta, encoded] -> Base.decode64!(encoded)
      _ -> raise "invalid data url"
    end
  end

  defp fetch_image_bytes(url) when is_binary(url) do
    case HttpClient.request(:get, url, [], nil, timeout: 60_000) do
      {:ok, {{_, status, _}, _headers, body}} when status in 200..299 -> body
      other -> raise "failed to download #{url}: #{inspect(other)}"
    end
  end

  defp print_summary(batch, manifest_path, manifest) do
    IO.puts("\n=== Collection test complete ===")
    IO.puts("batch_id:      #{batch.id}")
    IO.puts("collection_id: #{manifest["collectionId"]}")
    IO.puts("status:        #{batch.status}")
    IO.puts("manifest:      #{manifest_path}")

    Enum.each(manifest["files"], fn {name, meta} ->
      case meta do
        %{"status" => "completed", "bytes" => bytes} ->
          IO.puts("  saved #{name} (#{bytes} bytes)")

        %{"status" => "failed", "error" => error} ->
          IO.puts(:stderr, "  FAILED #{name}: #{error}")

        other ->
          IO.puts(:stderr, "  skipped #{name}: #{inspect(other)}")
      end
    end)

    if batch.failed_jobs > 0, do: System.halt(1)
  end

  defp load_env(path) do
    if File.exists?(path) do
      path
      |> File.read!()
      |> String.split("\n")
      |> Enum.each(&load_env_line/1)
    end
  end

  defp load_env_line(line) do
    line = String.trim(line)

    if line != "" and not String.starts_with?(line, "#") do
      case String.split(line, "=", parts: 2) do
        [key, value] ->
          value = value |> String.trim() |> trim_quotes()

          if System.get_env(key) in [nil, ""], do: System.put_env(key, value)

        _ ->
          :ok
      end
    end
  end

  defp trim_quotes("\"" <> rest), do: String.trim_trailing(rest, "\"")
  defp trim_quotes("'" <> rest), do: String.trim_trailing(rest, "'")
  defp trim_quotes(value), do: value

  defp present?(value) when is_binary(value), do: String.trim(value) != ""
  defp present?(_), do: false
end

CollectionTestRunner.run()
