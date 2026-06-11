# Creates style-edit collection batch(es) directly in the Elixir backend (no HTTP).
# Run from repo root:
#   cd backend && mix run ../scripts/trigger-collection-batch.exs
#
# Env:
#   COLLECTION_CATEGORY — category id, or "all" for one batch per category (default: first category)

alias AvatarBackend.Batches
alias AvatarBackend.CollectionCatalog

defmodule CollectionRecipeSupport do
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

  def load_recipes(path) do
    path |> File.read!() |> Jason.decode!()
  end

  def resolve_category_id(recipes) do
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

  def build_specs(recipes) do
    category_id = resolve_category_id(recipes)

    cond do
      is_list(Map.get(recipes, "categories")) and category_id == "all" ->
        case CollectionCatalog.categories() do
          {:ok, categories} ->
            Enum.map(categories, fn category ->
              {:ok, spec} = CollectionCatalog.batch_spec(category.id)
              spec
            end)

          _ ->
            Enum.map(recipes["categories"], &build_category_spec(recipes, &1))
        end

      is_list(Map.get(recipes, "categories")) and is_binary(category_id) ->
        case CollectionCatalog.batch_spec(category_id) do
          {:ok, spec} ->
            [spec]

          {:error, _} ->
            case Enum.find(recipes["categories"], &(&1["id"] == category_id)) do
              nil -> raise "Unknown collection category: #{category_id}"
              category -> [build_category_spec(recipes, category)]
            end
        end

      true ->
        [legacy_spec(recipes)]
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

  defp legacy_spec(recipes) do
    %{
      "prompt" => System.get_env("COLLECTION_BASE_PROMPT") || recipes["basePrompt"],
      "model" =>
        System.get_env("BATCH_MODEL") || recipes["model"] || "google/gemini-2.5-flash-image",
      "styleEdits" => build_style_edits(recipes["styleEdits"] || [])
    }
  end

  defp build_style_edits(edits) do
    Enum.map(edits, fn
      %{"id" => id, "prompt" => prompt} ->
        %{"id" => id, "prompt" => prompt}

      %{"id" => id, "recipe" => recipe} ->
        %{"id" => id, "prompt" => recipe_to_prompt(id, recipe)}

      %{"id" => id} ->
        %{"id" => id, "prompt" => "Apply #{id} styling while preserving face identity and pose"}
    end)
  end

  def category_ids(recipes) do
    recipes
    |> Map.get("categories", [])
    |> Enum.map(& &1["id"])
  end
end

uid = System.get_env("AVATAR_USER_ID") || "local"
recipes_path = Path.expand("../scripts/collection-recipes.json", __DIR__)
recipes = CollectionRecipeSupport.load_recipes(recipes_path)
specs = CollectionRecipeSupport.build_specs(recipes)

if specs == [] do
  IO.puts(:stderr, "No collection specs found")
  System.halt(1)
end

category_id = CollectionRecipeSupport.resolve_category_id(recipes)

if category_id == "all" do
  IO.puts("Creating #{length(specs)} category collection batches...")
else
  IO.puts("Creating collection batch for category: #{category_id}")
end

Enum.with_index(specs, 1)
|> Enum.each(fn {spec, index} ->
  label = Map.get(spec, "categoryName") || Map.get(spec, "category") || "collection"

  case Batches.create_batch(uid, [spec]) do
    {:ok, batch} ->
      jobs = Batches.list_jobs(batch.id)
      base = Enum.find(jobs, &(&1.kind == :base))
      edits = Enum.filter(jobs, &(&1.kind == :edit))

      IO.puts("\n=== Collection batch created [#{index}/#{length(specs)}] #{label} ===")
      IO.puts("batch_id:       #{batch.id}")
      IO.puts("total_jobs:     #{batch.total_jobs}")
      IO.puts("collection_id:  #{base && base.collection_id}")
      IO.puts("base_job_id:    #{base && base.id}")
      IO.puts("style_edits:    #{length(edits)}")

      Enum.each(edits, fn job ->
        IO.puts(
          "  - #{job.style_id} tier=#{job.style_tier} parent=#{job.parent_job_id} collection=#{job.collection_id}"
        )
      end)

    {:error, reason} ->
      IO.puts(:stderr, "Failed for #{label}: #{inspect(reason)}")
      System.halt(1)
  end
end)
