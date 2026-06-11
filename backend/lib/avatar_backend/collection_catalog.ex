defmodule AvatarBackend.CollectionCatalog do
  alias AvatarBackend.CollectionRecipes

  @moduledoc """
  Loads collection category metadata mirrored from `scripts/collection-recipes.json`
  into `priv/gacha/collection-recipes.json`.

  Bridges programmatic collection batches and the gacha catalog so both systems
  share the same category / tier structure.
  """

  @recipes_name "collection-recipes.json"
  @recipes_cache_key {__MODULE__, :recipes}
  @recipe_map_cache_key {__MODULE__, :recipe_map}

  @type category :: %{
          id: String.t(),
          name: String.t(),
          description: String.t() | nil,
          base_prompt: String.t() | nil,
          characters: [map()],
          collection_tiers: [map()]
        }

  @doc "Absolute path to the mirrored collection recipes file."
  def recipes_path do
    Path.join(AvatarBackend.Gacha.Catalog.gacha_dir(), @recipes_name)
  end

  @doc "Returns parsed collection recipes, or `{:error, reason}`."
  def load do
    case :persistent_term.get(@recipes_cache_key, :missing) do
      recipes when is_map(recipes) ->
        {:ok, recipes}

      :missing ->
        with {:ok, recipes} <- load_from_disk() do
          :persistent_term.put(@recipes_cache_key, recipes)
          {:ok, recipes}
        end
    end
  end

  @doc "Returns the tier-1 style edit recipe map for a collection recipe id."
  def style_edit_recipe(recipe_id) when is_binary(recipe_id) do
    case recipe_map() do
      %{^recipe_id => recipe} -> {:ok, recipe}
      _ -> {:error, :recipe_not_found}
    end
  end

  defp recipe_map do
    case :persistent_term.get(@recipe_map_cache_key, :missing) do
      map when is_map(map) ->
        map

      :missing ->
        map = build_recipe_map()
        :persistent_term.put(@recipe_map_cache_key, map)
        map
    end
  end

  defp build_recipe_map do
    case File.read(recipes_path()) do
      {:ok, body} ->
        with {:ok, %{"categories" => categories}} <- Jason.decode(body) do
          categories
          |> Enum.flat_map(fn category ->
            tier_one =
              (Map.get(category, "collectionTiers") || [])
              |> Enum.find(&(Map.get(&1, "tier") == 1))

            for edit <- Map.get(tier_one || %{}, "styleEdits", []),
                recipe = Map.get(edit, "recipe"),
                is_map(recipe),
                id = Map.get(edit, "id"),
                is_binary(id) do
              {id, recipe}
            end
          end)
          |> Map.new()
        else
          _ -> %{}
        end

      _ ->
        %{}
    end
  end

  defp load_from_disk do
    case File.read(recipes_path()) do
      {:ok, body} ->
        case Jason.decode(body) do
          {:ok, json} when is_map(json) -> {:ok, normalize(json)}
          _ -> {:error, :invalid_collection_catalog}
        end

      {:error, :enoent} ->
        {:error, :collection_catalog_not_found}

      {:error, reason} ->
        {:error, reason}
    end
  end

  @doc "Lists collection categories with character counts."
  def categories do
    case load() do
      {:ok, %{categories: categories}} -> {:ok, categories}
      error -> error
    end
  end

  @doc "Fetches a single collection category by id."
  def category(category_id) when is_binary(category_id) do
    with {:ok, categories} <- categories() do
      case Enum.find(categories, &(&1.id == category_id)) do
        nil -> {:error, :category_not_found}
        category -> {:ok, category}
      end
    end
  end

  @doc "Finds a collection character by gacha character id or recipe id."
  def find_character(subject) when is_binary(subject) do
    with {:ok, categories} <- categories() do
      categories
      |> Enum.reduce_while({:error, :character_not_found}, fn category, _acc ->
        case Enum.find(category.characters, &matches_character?(&1, subject)) do
          nil -> {:cont, {:error, :character_not_found}}
          character -> {:halt, {:ok, Map.put(character, :category, category)}}
        end
      end)
    end
  end

  @doc "Summary stats for forge / API surfaces."
  def stats do
    case load() do
      {:ok, %{categories: categories}} ->
        %{
          category_count: length(categories),
          character_count: Enum.sum(Enum.map(categories, &length(&1.characters))),
          categories:
            Enum.map(categories, fn category ->
              %{
                id: category.id,
                name: category.name,
                description: category.description,
                character_count: length(category.characters),
                tier_count: length(category.collection_tiers)
              }
            end)
        }

      {:error, _} ->
        %{category_count: 0, character_count: 0, categories: []}
    end
  end

  @doc "Builds a programmatic collection batch spec for a category."
  def batch_spec(category_id) when is_binary(category_id) do
    with {:ok, category} <- category(category_id),
         {:ok, recipes} <- load() do
      {:ok,
       %{
         "prompt" => category.base_prompt || recipes.base_prompt,
         "model" => recipes.model,
         "category" => category.id,
         "categoryName" => category.name,
         "collectionTiers" => Enum.map(category.collection_tiers, &tier_spec/1)
       }}
    end
  end

  defp normalize(%{"categories" => categories} = json) when is_list(categories) do
    %{
      base_prompt: Map.get(json, "basePrompt"),
      model: Map.get(json, "model"),
      categories: Enum.map(categories, &normalize_category/1)
    }
  end

  defp normalize(_), do: %{base_prompt: nil, model: nil, categories: []}

  defp normalize_category(category) do
    tiers = Map.get(category, "collectionTiers", [])

    %{
      id: category["id"],
      name: category["name"],
      description: Map.get(category, "description"),
      base_prompt: Map.get(category, "basePrompt"),
      collection_tiers: tiers,
      characters: characters_from_tiers(category["id"], tiers)
    }
  end

  defp characters_from_tiers(category_id, tiers) do
    tier_one = Enum.find(tiers, &(Map.get(&1, "tier") == 1))

    (Map.get(tier_one || %{}, "styleEdits") || [])
    |> Enum.map(fn edit ->
      recipe_id = edit["id"]
      character_id = recipe_id |> String.replace_prefix("pfp_", "")

      %{
        id: character_id,
        recipe_id: recipe_id,
        name: humanize_id(character_id),
        category_id: category_id
      }
    end)
  end

  defp tier_spec(tier) do
    %{
      "tier" => Map.get(tier, "tier"),
      "parentTier" => Map.get(tier, "parentTier"),
      "styleEdits" =>
        Enum.map(Map.get(tier, "styleEdits", []), fn edit ->
          %{
            "id" => edit["id"],
            "prompt" => collection_style_prompt(tier, edit)
          }
        end)
    }
    |> Enum.reject(fn {_key, value} -> is_nil(value) end)
    |> Map.new()
  end

  defp collection_style_prompt(%{"tier" => 1}, %{"id" => id, "recipe" => recipe})
       when is_binary(id) and is_map(recipe) do
    CollectionRecipes.collection_base_prompt(id, recipe)
  end

  defp collection_style_prompt(_tier, %{"id" => id, "recipe" => recipe})
       when is_binary(id) and is_map(recipe) do
    name = CollectionRecipes.humanize_recipe_id(id)
    CollectionRecipes.recipe_to_prompt(name, recipe, name)
  end

  defp collection_style_prompt(_tier, %{"id" => id, "prompt" => prompt}) when is_binary(id),
    do: prompt

  defp collection_style_prompt(_tier, _), do: nil

  defp matches_character?(character, subject) do
    character.id == subject or character.recipe_id == subject or
      ("pfp_" <> character.id) == subject
  end

  defp humanize_id(id) do
    id
    |> String.split("_")
    |> Enum.map_join(" ", &String.capitalize/1)
  end
end
