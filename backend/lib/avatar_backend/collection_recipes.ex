defmodule AvatarBackend.CollectionRecipes do
  @moduledoc """
  Turns structured style recipes into generation prompts. Shared by gacha pulls,
  collection scripts, and batch automation.
  """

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
    recipe = Map.drop(recipe, ["gachaTier", "collectionTier", "collectionCategory", "collectionRecipeId"])
    lines =
      [
        "Transform this portrait of #{character_name} into the #{style_name} look.",
        "Preserve face identity, bone structure, and pose from the reference image.",
        section("Background", recipe["background"] || recipe[:background]),
        section("Costume", recipe["costume_visible_region_only"] || recipe[:costume_visible_region_only]),
        section("Accessories", recipe["accessories"] || recipe[:accessories]),
        section("VFX", recipe["vfx_sfx"] || recipe[:vfx_sfx]),
        section("Additional elements", recipe["additional_elements"] || recipe[:additional_elements]),
        section("Facial expression", recipe["facial_expression"] || recipe[:facial_expression])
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

  defp merge_section(%{"description" => left}, %{"description" => right})
       when is_binary(left) and is_binary(right) do
    %{"description" => "#{left}; #{right}"}
  end

  defp merge_section(left, right) when is_map(left) and is_map(right), do: Map.merge(left, right)
  defp merge_section(_left, right), do: right
end
