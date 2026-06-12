defmodule AvatarBackendWeb.Marketplace.CategoryNav do
  @moduledoc false

  @worlds [
    %{id: "all", label: "All Worlds", categories: []},
    %{
      id: "deep_void",
      label: "Depths & Dead",
      categories: ~w(abyssal_depths dark_arcane voidseekers undead_legion)
    },
    %{
      id: "sacred_spirit",
      label: "Spirit & Sky",
      categories: ~w(celestial_orders eastern_spirits elemental_cosmic fae_sylvan)
    },
    %{
      id: "steel_neon",
      label: "Steel & Neon",
      categories: ~w(netrunners ronin wild_frontier brutish_horde)
    },
    %{id: "mythic", label: "Mythic", categories: ~w(mythic_beasts)}
  ]

  def worlds, do: @worlds

  def world_tabs, do: Enum.map(@worlds, &{&1.id, &1.label})

  def world_label("all"), do: "All Worlds"

  def world_label(world_id) do
    case Enum.find(@worlds, &(&1.id == world_id)) do
      %{label: label} -> label
      _ -> "All Worlds"
    end
  end

  def categories_for_world("all"), do: []
  def categories_for_world(world_id), do: world_categories(world_id)

  def world_for_category(""), do: "all"

  def world_for_category(category) when is_binary(category) do
    Enum.find_value(@worlds, "all", fn world ->
      if category in world.categories, do: world.id
    end)
  end

  def resolve_world(params_world, category) do
    world = blank_to_all(params_world)
    derived = world_for_category(category)

    cond do
      category != "" and world != "all" and category not in categories_for_world(world) -> derived
      category != "" -> derived
      world != "" -> world
      true -> "all"
    end
  end

  def category_tabs(world_id, _available_categories) when world_id in ["", "all"], do: []

  def category_tabs(world_id, available_categories) do
    world_id
    |> categories_for_world()
    |> Enum.filter(&(&1 in available_categories))
    |> Enum.map(&{&1, format_category(&1)})
  end

  def show_category_tabs?(world_id, tabs), do: world_id not in ["", "all"] and length(tabs) > 1

  def filter_characters(characters, "all"), do: characters
  def filter_characters(characters, world_id), do: filter_characters(characters, world_id, world_categories(world_id))

  def filter_characters(characters, _world_id, []), do: characters

  def filter_characters(characters, _world_id, allowed) do
    allowed = MapSet.new(allowed)
    Enum.filter(characters, &(Map.get(&1, "category") in allowed))
  end

  def format_category(category) when is_binary(category) do
    category
    |> String.replace("_", " ")
    |> String.split()
    |> Enum.map_join(" ", &String.capitalize/1)
  end

  defp world_categories(world_id) do
    case Enum.find(@worlds, &(&1.id == world_id)) do
      %{categories: categories} -> categories
      _ -> []
    end
  end

  defp blank_to_all(nil), do: "all"
  defp blank_to_all(""), do: "all"
  defp blank_to_all(world), do: world
end
