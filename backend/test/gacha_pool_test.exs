defmodule AvatarBackend.Gacha.PoolTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Gacha.{Catalog, Pity, Pool, Registry, Spark, SrFloor, Stock}

  setup do
    Stock.reset()
    Registry.reset()
    Pity.reset()
    Spark.reset()
    SrFloor.reset()
    :ok
  end

  test "rate table exposes industry-style rarity disclosure" do
    table = Pool.rate_table()

    assert table.label =~ "UR"
    assert table.label =~ "SSR"
    assert Map.fetch!(table, "ur") < Map.fetch!(table, "ssr")
    assert Map.fetch!(table, "ssr") < Map.fetch!(table, "sr")
    assert Map.fetch!(table, "sr") < Map.fetch!(table, "r")
  end

  test "hard pity forces SSR+ when threshold is reached" do
    uid = "pity-pool-user"
    {:ok, index} = Catalog.load_index()
    dragon = Enum.find(index.characters, &(&1.id == "dragon"))

    available =
      for variation <- dragon.variations,
          Map.get(variation.recipe, "gachaTier") in ["ur", "ssr"],
          do: {"dragon", variation.id}

    Enum.each(1..9, fn _ ->
      assert :ok = Pity.record_pull(uid, "r")
    end)

    assert Pity.forced_tier(Pity.get(uid)) == "ssr"

    assert {:ok, _character, variation, meta} =
             Pool.pick(index, available, uid: uid, featured_category: "mythic_beasts")

    assert variation.id in ["archetype", "ascended", "mythic", "banner_sovereign"]
    assert meta.tier in ["ur", "ssr"]
  end

  test "collection characters expose abundant print variants with scarcity tiers" do
    {:ok, index} = Catalog.load_index()
    dragon = Enum.find(index.characters, &(&1.id == "dragon"))
    assert dragon
    assert length(dragon.variations) >= 250

    tiers =
      dragon.variations
      |> Map.new(fn variation -> {variation.id, variation.copies_per_case} end)

    assert tiers["mythic"] <= tiers["ascended"]
    assert tiers["ascended"] <= tiers["archetype"]
    assert tiers["mythic"] <= tiers["archetype"]
    assert Map.has_key?(tiers, "scale_sovereign")
    assert Map.has_key?(tiers, "banner_sovereign")
    assert Map.has_key?(tiers, "void_whisper")
    assert Map.has_key?(tiers, "wisp_lantern")
    assert Map.has_key?(tiers, "scale_dust")
    assert Map.has_key?(tiers, "hologram_sheen")
    assert Map.has_key?(tiers, "beastheart_flare")
    assert Map.has_key?(tiers, "wyrm_echo")
    assert Map.has_key?(tiers, "crown_jewel")
    assert Map.has_key?(tiers, "vapor_crown")
    assert Map.has_key?(tiers, "crimson_wash")
    assert Map.has_key?(tiers, "ember_pelt")
    assert Map.has_key?(tiers, "oracle_gleam")
    assert Map.has_key?(tiers, "dynasty_scale")
    assert Map.has_key?(tiers, "celestial_shard")
    assert Map.has_key?(tiers, "zephyr_trace")
    assert Map.has_key?(tiers, "neon_static")
    assert Map.has_key?(tiers, "dusk_chime")
    assert Map.has_key?(tiers, "echo_veil")
    assert Map.has_key?(tiers, "prestige_thread")
  end

  test "signature chase boost favors spotlight character archetype when unowned" do
    uid = "signature-chase-user"
    {:ok, index} = Catalog.load_index()
    dragon = Enum.find(index.characters, &(&1.id == "dragon"))
    dragon_arch =
      Pool.preview_slots(index, [{"dragon", "archetype"}],
        uid: uid,
        featured_category: "mythic_beasts",
        spotlight_character_id: "dragon"
      )

    off_spotlight =
      Pool.preview_slots(index, [{"phoenix", "archetype"}],
        uid: uid,
        featured_category: "mythic_beasts",
        spotlight_character_id: "dragon"
      )

    assert hd(dragon_arch).weight > hd(off_spotlight).weight

    {:ok, _} =
      Registry.claim_instance("dragon", "archetype", uid, %{
        display_name: "Owned",
        character_name: dragon.name,
        variation_name: "Dragon"
      })

    owned =
      Pool.preview_slots(index, [{"dragon", "archetype"}],
        uid: uid,
        featured_category: "mythic_beasts",
        spotlight_character_id: "dragon"
      )

    assert hd(dragon_arch).weight > hd(owned).weight
  end

  test "ascension chase boost favors ascended when archetype is owned" do
    uid = "ascension-chase-user"
    {:ok, index} = Catalog.load_index()
    dragon = Enum.find(index.characters, &(&1.id == "dragon"))
    phoenix = Enum.find(index.characters, &(&1.id == "phoenix"))

    previous = Application.get_env(:avatar_backend, :gacha_ascension_chase_boost)
    Application.put_env(:avatar_backend, :gacha_ascension_chase_boost, 2.0)
    on_exit(fn -> Application.put_env(:avatar_backend, :gacha_ascension_chase_boost, previous) end)

    {:ok, _} =
      Registry.claim_instance("phoenix", "archetype", uid, %{
        display_name: "Other",
        character_name: phoenix.name,
        variation_name: "Phoenix"
      })

    before =
      Pool.preview_slots(index, [{"dragon", "ascended"}],
        uid: uid,
        featured_category: "mythic_beasts"
      )

    {:ok, _} =
      Registry.claim_instance("dragon", "archetype", uid, %{
        display_name: "Base",
        character_name: dragon.name,
        variation_name: "Dragon"
      })

    boosted =
      Pool.preview_slots(index, [{"dragon", "ascended"}],
        uid: uid,
        featured_category: "mythic_beasts"
      )

    assert hd(boosted).weight > hd(before).weight
  end

  test "duplicate dampening lowers weight for owned R templates" do
    uid = "duplicate-user"
    {:ok, index} = Catalog.load_index()
    dragon = Enum.find(index.characters, &(&1.id == "dragon"))
    variation = Enum.find(dragon.variations, &(&1.id == "arcane_sigil"))
    slot = {"dragon", variation.id}

    fresh =
      Pool.preview_slots(index, [slot],
        uid: uid,
        featured_category: "mythic_beasts"
      )

    {:ok, _} =
      Registry.claim_instance("dragon", variation.id, uid, %{
        display_name: "Dup",
        character_name: dragon.name,
        variation_name: variation.name
      })

    owned =
      Pool.preview_slots(index, [slot],
        uid: uid,
        featured_category: "mythic_beasts"
      )

    assert hd(fresh).weight > hd(owned).weight
  end

  test "effective rates summarize weighted banner pool tiers" do
    {:ok, index} = Catalog.load_index()
    dragon = Enum.find(index.characters, &(&1.id == "dragon"))

    slots =
      for variation <- dragon.variations, do: {"dragon", variation.id}

    entries =
      Pool.preview_slots(index, slots,
        featured_category: "mythic_beasts",
        spotlight_character_id: "dragon"
      )

    rates = Pool.effective_rates(entries)
    assert rates.slot_count == length(dragon.variations)
    assert Map.fetch!(rates, "r") > Map.fetch!(rates, "ur")
  end

  test "character completion boost favors unowned featured characters" do
    uid = "completion-user"
    {:ok, index} = Catalog.load_index()
    dragon = Enum.find(index.characters, &(&1.id == "dragon"))
    phoenix = Enum.find(index.characters, &(&1.id == "phoenix"))
    slot = {"phoenix", hd(phoenix.variations).id}

    unowned =
      Pool.preview_slots(index, [slot],
        uid: uid,
        featured_category: "mythic_beasts"
      )

    {:ok, _} =
      Registry.claim_instance("dragon", "archetype", uid, %{
        display_name: "Owned",
        character_name: dragon.name,
        variation_name: "Dragon"
      })

    owned_dragon =
      Pool.preview_slots(index, [{"dragon", "archetype"}],
        uid: uid,
        featured_category: "mythic_beasts"
      )

    assert hd(unowned).weight > hd(owned_dragon).weight
  end

  test "novelty boost favors unowned template slots" do
    uid = "novelty-user"
    {:ok, index} = Catalog.load_index()
    dragon = Enum.find(index.characters, &(&1.id == "dragon"))
    variation = Enum.find(dragon.variations, &(&1.id == "arcane_sigil"))

    owned_slots = [{"dragon", "archetype"}]

    unowned =
      Pool.preview_slots(index, [{"dragon", variation.id}],
        uid: uid,
        featured_category: "mythic_beasts"
      )

    {:ok, _} =
      Registry.claim_instance("dragon", "archetype", uid, %{
        display_name: "Owned",
        character_name: dragon.name,
        variation_name: "Dragon"
      })

    owned =
      Pool.preview_slots(index, owned_slots,
        uid: uid,
        featured_category: "mythic_beasts"
      )

    assert hd(unowned).weight > hd(owned).weight
  end
end
