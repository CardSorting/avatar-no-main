defmodule AvatarBackend.Gacha.Blueprint do
  @moduledoc """
  Loads shared variation blueprints for collection characters.

  Blueprints describe print-run slot metadata so stock seeding and catalog
  discovery do not need to parse every variation sidecar up front.
  """

  alias AvatarBackend.Gacha.Catalog

  @type slot :: %{
          id: String.t(),
          gacha_tier: String.t(),
          variant_kind: String.t() | nil,
          collection_tier: integer() | nil,
          copies_per_case: pos_integer()
        }

  @type t :: %{
          id: String.t(),
          version: integer(),
          case_total: pos_integer(),
          expected_variations_per_character: pos_integer(),
          tier_counts: map(),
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

  @doc "Returns slot copy counts keyed by variation id."
  def slot_copies(%{slots: slots}) do
    Map.new(slots, fn slot -> {slot.id, slot.copies_per_case} end)
  end

  @doc "Total sealed-case capacity for one character using this blueprint."
  def character_capacity(%{slots: slots}) do
    Enum.reduce(slots, 0, fn slot, acc -> acc + slot.copies_per_case end)
  end

  defp normalize(json) do
    slots =
      (Map.get(json, "slots") || [])
      |> Enum.map(fn slot ->
        %{
          id: slot["id"],
          gacha_tier: slot["gachaTier"] || slot["gacha_tier"],
          variant_kind: slot["variantKind"] || slot["variant_kind"],
          collection_tier: slot["collectionTier"] || slot["collection_tier"],
          copies_per_case: slot["copiesPerCase"] || slot["copies_per_case"] || 1
        }
      end)

    %{
      id: Map.get(json, "id"),
      version: Map.get(json, "version") || 1,
      case_total: Map.get(json, "caseTotal") || Map.get(json, "case_total") || 2160,
      expected_variations_per_character:
        Map.get(json, "expectedVariationsPerCharacter") ||
          Map.get(json, "expected_variations_per_character") || length(slots),
      tier_counts: Map.get(json, "tierCounts") || Map.get(json, "tier_counts") || %{},
      slots: slots
    }
  end
end
