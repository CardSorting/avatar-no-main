defmodule AvatarBackend.Gacha.Blueprint do
  @moduledoc """
  Loads shared variation blueprints for collection characters.

  Blueprints describe layered accent slots and print-run metadata so stock
  seeding and catalog discovery avoid per-character variation sidecars.
  """

  alias AvatarBackend.Gacha.Catalog

  @type accent :: %{
          section: String.t(),
          description: String.t(),
          gacha_tier: String.t() | nil
        }

  @type slot :: %{
          id: String.t(),
          gacha_tier: String.t(),
          variant_kind: String.t() | nil,
          collection_tier: integer() | nil,
          copies_per_case: pos_integer(),
          base: String.t() | nil,
          layers: [String.t()]
        }

  @type category_blueprint :: %{
          spotlight: String.t() | nil,
          tier_counts: map(),
          ascended_overlay: map(),
          mythic_overlay: map(),
          slots: [slot()]
        }

  @type t :: %{
          id: String.t(),
          format: String.t() | nil,
          version: integer(),
          case_total: pos_integer(),
          expected_variations_per_character: pos_integer(),
          tier_counts: map(),
          accents: %{String.t() => accent()},
          categories: %{String.t() => category_blueprint()},
          slots: [slot()]
        }

  @doc "Loads a blueprint JSON file from priv/gacha/blueprints."
  def load(blueprint_id) when is_binary(blueprint_id) do
    path = Path.join([Catalog.gacha_dir(), "blueprints", "#{blueprint_id}.json"])

    with {:ok, body} <- File.read(path),
         {:ok, json} <- Jason.decode(body) do
      {:ok, normalize(json)}
    else
      {:error, :enoent} -> {:error, :blueprint_not_found}
      {:error, %Jason.DecodeError{}} -> {:error, :invalid_blueprint}
      error -> error
    end
  end

  @doc "Returns category-specific blueprint data."
  def category_blueprint(%{categories: categories}, category_id) when is_map(categories) do
    case Map.get(categories, category_id) do
      nil -> {:error, :category_blueprint_not_found}
      category -> {:ok, category}
    end
  end

  def category_blueprint(%{slots: slots} = blueprint, _category_id) when is_list(slots) do
    {:ok,
     %{
       spotlight: nil,
       tier_counts: blueprint.tier_counts,
       ascended_overlay: %{},
       mythic_overlay: %{},
       slots: slots
     }}
  end

  @doc "Returns slot copy counts keyed by variation id."
  def slot_copies(%{slots: slots}), do: slot_copies_from_slots(slots)

  def slot_copies(%{categories: categories}, category_id) when is_map(categories) do
    case Map.get(categories, category_id) do
      %{slots: slots} -> slot_copies_from_slots(slots)
      _ -> %{}
    end
  end

  @doc "Total sealed-case capacity for one character using category slots."
  def character_capacity(%{categories: categories}, category_id) when is_map(categories) do
    case Map.get(categories, category_id) do
      %{slots: slots} -> character_capacity_from_slots(slots)
      _ -> 0
    end
  end

  def character_capacity(%{slots: slots}), do: character_capacity_from_slots(slots)

  defp slot_copies_from_slots(slots) do
    Map.new(slots, fn slot -> {slot.id, slot.copies_per_case} end)
  end

  defp character_capacity_from_slots(slots) do
    Enum.reduce(slots, 0, fn slot, acc -> acc + slot.copies_per_case end)
  end

  defp normalize(json) do
    accents = normalize_accents(Map.get(json, "accents") || %{})
    categories = normalize_categories(Map.get(json, "categories") || %{})
    legacy_slots = normalize_slots(Map.get(json, "slots") || [])

    %{
      id: Map.get(json, "id"),
      format: Map.get(json, "format"),
      version: Map.get(json, "version") || 1,
      case_total: Map.get(json, "caseTotal") || Map.get(json, "case_total") || 2160,
      expected_variations_per_character:
        Map.get(json, "expectedVariationsPerCharacter") ||
          Map.get(json, "expected_variations_per_character") ||
          length(legacy_slots),
      tier_counts: Map.get(json, "tierCounts") || Map.get(json, "tier_counts") || %{},
      accents: accents,
      categories: categories,
      slots: legacy_slots
    }
  end

  defp normalize_accents(accents) when is_map(accents) do
    Map.new(accents, fn {id, accent} ->
      {id,
       %{
         section: accent["section"],
         description: accent["description"],
         gacha_tier: accent["gachaTier"] || accent["gacha_tier"]
       }}
    end)
  end

  defp normalize_categories(categories) when is_map(categories) do
    Map.new(categories, fn {category_id, category} ->
      {category_id,
       %{
         spotlight: category["spotlight"],
         tier_counts: category["tierCounts"] || category["tier_counts"] || %{},
         ascended_overlay: category["ascendedOverlay"] || category["ascended_overlay"] || %{},
         mythic_overlay: category["mythicOverlay"] || category["mythic_overlay"] || %{},
         slots: normalize_slots(category["slots"] || [])
       }}
    end)
  end

  defp normalize_slots(slots) when is_list(slots) do
    Enum.map(slots, fn slot ->
      %{
        id: slot["id"],
        gacha_tier: slot["gachaTier"] || slot["gacha_tier"],
        variant_kind: slot["variantKind"] || slot["variant_kind"],
        collection_tier: slot["collectionTier"] || slot["collection_tier"],
        copies_per_case: slot["copiesPerCase"] || slot["copies_per_case"] || 1,
        base: slot["base"],
        layers: slot["layers"] || []
      }
    end)
  end
end
