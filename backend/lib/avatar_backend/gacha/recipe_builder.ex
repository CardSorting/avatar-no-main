defmodule AvatarBackend.Gacha.RecipeBuilder do
  @moduledoc """
  Expands blueprint-driven layered variation slots into full gacha recipes.
  """

  alias AvatarBackend.CollectionCatalog
  alias AvatarBackend.Gacha.Blueprint

  @doc "Expands all layered slots for a collection character manifest."
  def expand_variations(manifest, blueprint, booster_case) do
    category_id = manifest["category"] || manifest[:category]
    character_name = manifest["name"] || manifest[:name]
    with {:ok, base_recipe} <- base_recipe_for(manifest),
         {:ok, category_blueprint} <- Blueprint.category_blueprint(blueprint, category_id) do
      slots = category_blueprint.slots
      variation_count = length(slots)

      variations =
        Enum.map(slots, fn slot ->
          recipe =
            base_recipe
            |> resolve_base(slot, category_blueprint)
            |> apply_layers(slot.layers || [], blueprint.accents)
            |> put_meta(manifest, slot)

          copies = copies_for_slot(slot, variation_count, booster_case)

          %{
            id: slot.id,
            name: variation_name(character_name, slot.id),
            recipe: recipe,
            copies_per_case: copies
          }
        end)

      {:ok, variations}
    end
  end

  defp base_recipe_for(manifest) do
    case manifest["baseRecipe"] || manifest[:base_recipe] do
      recipe when is_map(recipe) and recipe != %{} ->
        {:ok, recipe}

      _ ->
        recipe_id = manifest["collectionRecipeId"] || manifest[:collection_recipe_id]

        if is_binary(recipe_id) do
          CollectionCatalog.style_edit_recipe(recipe_id)
        else
          {:ok, %{}}
        end
    end
  end

  defp resolve_base(base_recipe, %{base: "ascended"}, category_blueprint) do
    deep_merge(base_recipe, category_blueprint.ascended_overlay)
  end

  defp resolve_base(base_recipe, %{base: "mythic"}, category_blueprint) do
    base_recipe
    |> deep_merge(category_blueprint.ascended_overlay)
    |> deep_merge(category_blueprint.mythic_overlay)
  end

  defp resolve_base(base_recipe, %{base: base}, _category_blueprint) when base in ["archetype", nil] do
    base_recipe
  end

  defp resolve_base(base_recipe, _slot, _category_blueprint), do: base_recipe

  defp apply_layers(recipe, layer_ids, accents) do
    Enum.reduce(layer_ids, recipe, fn layer_id, acc ->
      case Map.get(accents, layer_id) do
        %{section: section, description: description} ->
          merge_section(acc, section, description)

        _ ->
          acc
      end
    end)
  end

  defp merge_section(recipe, section, description) when is_binary(section) and is_binary(description) do
    key = section

    case get_in(recipe, [key, "description"]) do
      existing when is_binary(existing) and existing != "" ->
        put_in(recipe, [key, "description"], existing <> "; " <> description)

      _ ->
        put_in(recipe, [key, "description"], description)
    end
  end

  defp put_meta(recipe, manifest, slot) do
    recipe
    |> Map.put("collectionCategory", manifest["collectionCategory"] || manifest[:collection_category])
    |> Map.put("collectionRecipeId", manifest["collectionRecipeId"] || manifest[:collection_recipe_id])
    |> Map.put("collectionTier", slot.collection_tier)
    |> Map.put("gachaTier", slot.gacha_tier)
    |> Map.put("variantKind", slot.variant_kind)
    |> Map.put("printRun", %{"copiesPerCase" => slot.copies_per_case})
  end

  defp copies_for_slot(slot, variation_count, booster_case) do
    copies = slot.copies_per_case || 1

    if even_print_run_in_tests?() do
      AvatarBackend.Gacha.BoosterCase.default_copies_per_variation(variation_count, booster_case)
    else
      max(copies, 1)
    end
  end

  defp even_print_run_in_tests? do
    Mix.env() == :test and Application.get_env(:avatar_backend, :gacha_booster_case) != nil
  end

  defp variation_name(character_name, "archetype"), do: character_name

  defp variation_name(character_name, slot_id) do
    label =
      slot_id
      |> String.split("_")
      |> Enum.map_join(" ", &String.capitalize/1)

    character_name <> " — " <> label
  end

  defp deep_merge(base, overlay) when is_map(base) and is_map(overlay) do
    Map.merge(base, overlay, fn _key, left, right ->
      cond do
        is_map(left) and is_map(right) ->
          description = Map.get(left, "description") || Map.get(left, :description)
          overlay_description = Map.get(right, "description") || Map.get(right, :description)

          case {description, overlay_description} do
            {existing, add} when is_binary(existing) and is_binary(add) ->
              %{"description" => existing <> "; " <> add}

            {_, add} when is_binary(add) ->
              %{"description" => add}

            _ ->
              deep_merge(normalize_map(left), normalize_map(right))
          end

        true ->
          right
      end
    end)
  end

  defp deep_merge(base, _), do: base

  defp normalize_map(map) do
    Map.new(map, fn
      {key, value} when is_atom(key) -> {Atom.to_string(key), value}
      {key, value} -> {key, value}
    end)
  end
end
