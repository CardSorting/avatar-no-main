defmodule AvatarBackend.CollectionRecipes do
  @moduledoc """
  Turns structured style recipes into generation prompts. Shared by gacha pulls,
  collection scripts, and batch automation.
  """

  @collection_base_prefix "A close-up portrait of a"

  @doc """
  Prefix applied to tier-1 collection base-image prompts.
  """
  def collection_base_prefix, do: @collection_base_prefix

  @doc """
  Humanizes a collection recipe id such as `pfp_dragon` into `Dragon`.
  """
  def humanize_recipe_id(recipe_id) when is_binary(recipe_id) do
    recipe_id
    |> String.replace_prefix("pfp_", "")
    |> String.split("_")
    |> Enum.map_join(" ", &String.capitalize/1)
  end

  @doc """
  Builds a tier-1 collection base-image prompt (text-to-image archetype generation).
  """
  def collection_base_prompt(recipe_id, recipe)
      when is_binary(recipe_id) and is_map(recipe) do
    subject = humanize_recipe_id(recipe_id) |> String.downcase()

    recipe
    |> Map.drop(["gachaTier", "collectionTier", "collectionCategory", "collectionRecipeId"])
    |> recipe_sections()
    |> then(fn sections ->
      ([@collection_base_prefix <> " " <> subject <> "."] ++ sections)
      |> Enum.reject(&is_nil/1)
      |> Enum.join(" ")
    end)
  end

  @doc """
  Deep-merges overlay recipe sections onto a base recipe (used for ascended tiers).
  """
  def merge_recipes(base, overlay) when is_map(base) and is_map(overlay) do
    Map.merge(base, overlay, fn _key, left, right ->
      merge_section(left, right)
    end)
  end

  def merge_recipes(base, _overlay), do: base

  @doc """
  Resolves the recipe map for a gacha variation, honoring collection tier metadata.
  """
  def variation_recipe(%{recipe: recipe}) when is_map(recipe), do: recipe
  def variation_recipe(_), do: %{}

  @doc """
  Builds a style-edit prompt for a character reference.

  `style_name` is the human-facing recipe title shown in the UI (not the raw id).
  """
  def recipe_to_prompt(style_name, recipe, character_name \\ "the character")
      when is_binary(style_name) and is_map(recipe) do
    recipe
    |> Map.drop(["gachaTier", "collectionTier", "collectionCategory", "collectionRecipeId"])
    |> then(fn cleaned ->
      [
        "Transform this portrait of #{character_name} into the #{style_name} look.",
        "Preserve face identity, bone structure, and pose from the reference image."
        | recipe_sections(cleaned)
      ]
      |> Enum.reject(&is_nil/1)
      |> Enum.join(" ")
    end)
  end

  defp recipe_sections(recipe) do
    [
      section("Background", recipe["background"] || recipe[:background]),
      section("Costume", recipe["costume_visible_region_only"] || recipe[:costume_visible_region_only]),
      section("Accessories", recipe["accessories"] || recipe[:accessories]),
      section("VFX", recipe["vfx_sfx"] || recipe[:vfx_sfx]),
      section("Additional elements", recipe["additional_elements"] || recipe[:additional_elements]),
      section("Facial expression", recipe["facial_expression"] || recipe[:facial_expression])
    ]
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

  defp merge_section(%{"description" => left}, %{"description" => right})
       when is_binary(left) and is_binary(right) do
    %{"description" => "#{left}; #{right}"}
  end

  defp merge_section(left, right) when is_map(left) and is_map(right), do: Map.merge(left, right)
  defp merge_section(_left, right), do: right
end
