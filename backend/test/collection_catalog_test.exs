defmodule AvatarBackend.CollectionCatalogTest do
  use ExUnit.Case, async: true

  alias AvatarBackend.{CollectionCatalog, CollectionRecipes}
  alias AvatarBackend.Gacha.{Blueprint, Catalog}

  test "loads mirrored collection categories" do
    assert {:ok, categories} = CollectionCatalog.categories()
    assert length(categories) == 10
    assert Enum.all?(categories, &(&1.id && &1.name))
    assert Enum.sum(Enum.map(categories, &length(&1.characters))) == 1100
  end

  test "builds batch spec for a collection category" do
    assert {:ok, spec} = CollectionCatalog.batch_spec("mythic_beasts")
    assert spec["category"] == "mythic_beasts"
    assert length(spec["collectionTiers"]) >= 2
    assert length(hd(spec["collectionTiers"])["styleEdits"]) == 110

    tier_one = Enum.find(spec["collectionTiers"], &(&1["tier"] == 1))
    dragon = Enum.find(tier_one["styleEdits"], &(&1["id"] == "pfp_dragon"))

    assert String.starts_with?(dragon["prompt"], CollectionRecipes.collection_base_prefix())
    assert dragon["prompt"] =~ "dragon"
    refute String.starts_with?(dragon["prompt"], "Transform this portrait")

    tier_two = Enum.find(spec["collectionTiers"], &(&1["tier"] == 2))
    ascended = hd(tier_two["styleEdits"])
    assert String.starts_with?(ascended["prompt"], "Transform this portrait")
  end

  test "gacha collection characters mirror collection recipe ids" do
    assert {:ok, index} = Catalog.load_index()

    collection_characters =
      Enum.filter(index.characters, fn character ->
        String.starts_with?(character.category, "mythic_") or
          character.category in [
            "abyssal_depths",
            "fae_sylvan",
            "wild_frontier",
            "undead_legion",
            "dark_arcane",
            "celestial_orders",
            "elemental_cosmic",
            "eastern_spirits",
            "brutish_horde"
          ]
      end)

    assert length(collection_characters) == 1100

    dragon = Enum.find(collection_characters, &(&1.id == "dragon"))
    assert dragon.name == "Dragon"
    assert length(dragon.variations) >= Catalog.min_variations_per_character()
    assert Enum.any?(dragon.variations, &(&1.id == "archetype"))
    assert Enum.any?(dragon.variations, &(&1.id == "ascended"))
  end

  test "mixed variation slots use tier-balanced layer depth and accent pools" do
    assert {:ok, blueprint} = Blueprint.load("collection-standard")
    assert {:ok, category} = Blueprint.category_blueprint(blueprint, "mythic_beasts")

    mixed =
      Enum.filter(category.slots, fn slot ->
        is_binary(slot.variant_kind) and String.starts_with?(slot.variant_kind, "mixed_")
      end)

    assert mixed != []

    for slot <- mixed do
      layer_tiers =
        Enum.map(slot.layers, fn layer_id ->
          case Map.get(blueprint.accents, layer_id) do
            %{gacha_tier: tier} -> tier
            _ -> nil
          end
        end)

      assert Enum.all?(layer_tiers, &is_binary/1)

      case slot.gacha_tier do
        "ssr" ->
          assert length(slot.layers) in 3..4
          assert Enum.all?(layer_tiers, &(&1 in ["ssr", "sr"]))

        "sr" ->
          assert length(slot.layers) == 4
          assert Enum.all?(layer_tiers, &(&1 == "sr"))

        "r" ->
          assert length(slot.layers) in 4..5
          assert Enum.all?(layer_tiers, &(&1 == "r"))
      end
    end
  end

  test "finds characters by recipe id" do
    assert {:ok, character} = CollectionCatalog.find_character("pfp_dragon")
    assert character.id == "dragon"
    assert character.category.id == "mythic_beasts"
  end
end
