# Creates a style-edit collection batch directly in the Elixir backend (no HTTP).
# Run from repo root:
#   cd backend && mix run ../scripts/trigger-collection-batch.exs

alias AvatarBackend.Batches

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

uid = System.get_env("AVATAR_USER_ID") || "local"
recipes_path = Path.expand("../scripts/collection-recipes.json", __DIR__)

spec =
  if File.exists?(recipes_path) do
    recipes = recipes_path |> File.read!() |> Jason.decode!()

    style_edits =
      Enum.map(recipes["styleEdits"] || [], fn
        %{"id" => id, "prompt" => prompt} ->
          %{"id" => id, "prompt" => prompt}

        %{"id" => id, "recipe" => recipe} ->
          %{"id" => id, "prompt" => CollectionRecipes.recipe_to_prompt(id, recipe)}
      end)

    %{
      "prompt" => System.get_env("COLLECTION_BASE_PROMPT") || recipes["basePrompt"],
      "model" =>
        System.get_env("BATCH_MODEL") || recipes["model"] || "google/gemini-2.5-flash-image",
      "styleEdits" => style_edits
    }
  else
    %{
      "prompt" =>
        System.get_env("COLLECTION_BASE_PROMPT") ||
          "A close-up portrait of a futuristic cyberpunk character, neon lighting, detailed digital art style",
      "model" => System.get_env("BATCH_MODEL") || "google/gemini-2.5-flash-image",
      "styleEdits" => []
    }
  end

case Batches.create_batch(uid, [spec]) do
  {:ok, batch} ->
    jobs = Batches.list_jobs(batch.id)
    base = Enum.find(jobs, &(&1.kind == :base))
    edits = Enum.filter(jobs, &(&1.kind == :edit))

    IO.puts("\n=== Collection batch created ===")
    IO.puts("batch_id:       #{batch.id}")
    IO.puts("total_jobs:     #{batch.total_jobs}")
    IO.puts("collection_id:  #{base && base.collection_id}")
    IO.puts("base_job_id:    #{base && base.id}")
    IO.puts("style_edits:    #{length(edits)}")

    Enum.each(edits, fn job ->
      IO.puts("  - #{job.style_id} parent=#{job.parent_job_id} collection=#{job.collection_id}")
    end)

  {:error, reason} ->
    IO.puts(:stderr, "Failed: #{inspect(reason)}")
    System.halt(1)
end
