defmodule AvatarBackend.CollectionRecipes do
  @moduledoc """
  Turns structured style recipes into generation prompts. Shared by gacha pulls,
  collection scripts, and batch automation.
  """

  @doc """
  Builds a style-edit prompt for a character reference.

  `style_name` is the human-facing recipe title shown in the UI (not the raw id).
  """
  def recipe_to_prompt(style_name, recipe, character_name \\ "the character")
      when is_binary(style_name) and is_map(recipe) do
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
end
