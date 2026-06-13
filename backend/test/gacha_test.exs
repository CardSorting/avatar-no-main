defmodule AvatarBackend.GachaTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Gacha
  alias AvatarBackend.Gacha.{Catalog, Pity, Pulls, Registry, Spark, SrFloor, Stock}

  setup do
    Stock.reset()
    Registry.reset()
    Pity.reset()
    Spark.reset()
    SrFloor.reset()
    :ok
  end

  test "each base character has at least eight variations" do
    assert {:ok, index} = Catalog.load_index()

    for character <- index.characters do
      assert length(character.variations) >= Catalog.min_variations_per_character()
    end

    assert length(index.variations) >= Catalog.min_variations_per_character()
  end

  test "index loads booster case defaults and character manifests" do
    assert {:ok, index} = Catalog.load_index()
    assert length(index.characters) == 1109
    assert length(index.variations) == 8
    assert length(index.categories) == 13
    assert index.booster_case.boxes_per_case == 6
    assert index.booster_case.packs_per_box == 36
    assert index.booster_case.cards_per_pack == 10
    refute Map.has_key?(hd(index.characters), :reference_image)
  end

  test "legacy characters default to even print runs inside a case" do
    assert {:ok, index} = Catalog.load_index()
    character = Enum.find(index.characters, &(&1.id == "cipher_nine"))
    expected = AvatarBackend.Gacha.BoosterCase.default_copies_per_variation(length(character.variations))
    assert Enum.all?(character.variations, &(&1.copies_per_case == expected))
  end

  test "collection characters use scarcity-weighted print runs" do
    assert {:ok, index} = Catalog.load_index()
    dragon = Enum.find(index.characters, &(&1.id == "dragon"))
    ascended = Enum.find(dragon.variations, &(&1.id == "ascended"))
    archetype = Enum.find(dragon.variations, &(&1.id == "archetype"))

    assert ascended.copies_per_case < archetype.copies_per_case
  end

  test "load_character loads reference image lazily" do
    assert {:ok, index} = Catalog.load_index()
    character_meta = hd(index.characters)
    assert {:ok, character} = Catalog.load_character(character_meta)
    assert String.starts_with?(character.reference_image, "data:image/")
    assert length(character.variations) >= 8
  end

  test "every catalog character has a dedicated portrait file" do
    assert {:ok, index} = Catalog.load_index()

    for character <- index.characters do
      assert Catalog.portrait_available?(character),
             "missing portrait for #{character.id}"

      assert {:ok, path} = Catalog.portrait_path(character)
      assert Path.basename(path) == "#{character.id}.png"
    end

    sample = Enum.find(index.characters, &(&1.id == "dragon")) || hd(index.characters)
    assert {:ok, loaded} = Catalog.load_character(sample)
    assert String.starts_with?(loaded.reference_image, "data:image/")
    assert length(loaded.variations) >= 250
  end

  test "roll only considers variation slots with remaining stock" do
    assert {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    variation = hd(character.variations)

    assert {:ok, _instance_id} =
             Registry.claim_instance(character.id, variation.id, "other-user", %{
               display_name: "Test",
               character_name: character.name,
               variation_name: variation.name
             })

    refute {character.id, variation.id} in Stock.available_slots()
    assert {:ok, _pull} = Gacha.roll()
  end

  test "create_pull mints unique owned instances" do
    uid = "test-user"

    assert {:ok, %{batch: batch, pull: pull}} = Gacha.create_pull(uid)
    assert batch.total_jobs == 1
    assert is_binary(pull.display_name)
    assert pull.gacha_tier in ["ur", "ssr", "sr", "r", nil]
    assert is_map(pull.pity)
    assert String.starts_with?(pull.collectible_id, "inst_")

    stored = Pulls.get(batch.id)
    assert stored.display_name == pull.display_name
    assert stored.variation.name == pull.variation.name
  end

  test "create_pull deducts pack credits from the user's balance" do
    alias AvatarBackend.Credits

    uid = "pull-credits-user"
    cost = Gacha.pack_cost()
    assert cost > 0

    assert {:ok, %{credits_remaining: before}} = Credits.get_user_credits(uid, nil)
    assert before >= cost

    assert {:ok, _result} = Gacha.create_pull(uid)

    assert {:ok, %{credits_remaining: remaining}} = Credits.get_user_credits(uid, nil)
    assert remaining == before - cost
  end

  test "create_pull returns insufficient_credits when balance is too low" do
    alias AvatarBackend.Credits

    uid = "pull-broke-user"
    cost = Gacha.pack_cost()

    assert {:ok, %{credits_remaining: balance}} = Credits.get_user_credits(uid, nil)
    spend = max(balance - cost + 1, balance)
    assert {:ok, _} = Credits.spend_credits(uid, nil, spend, "model", "drain-for-pull-test", "test")

    assert {:error, :insufficient_credits} = Gacha.create_pull(uid)
  end

  test "the same variation can be minted until its print run is exhausted" do
    assert {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    variation = hd(character.variations)

    assert {:ok, first} =
             Registry.claim_instance(character.id, variation.id, "user-a", %{
               display_name: "A",
               character_name: character.name,
               variation_name: variation.name
             })

    assert {:error, :sold_out} =
             Registry.claim_instance(character.id, variation.id, "user-b", %{
               display_name: "B",
               character_name: character.name,
               variation_name: variation.name
             })

    assert first != nil
    assert Stock.remaining(character.id, variation.id) == 0
  end

  test "characters stay pullable while any variation still has stock" do
    assert {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    [first | rest] = character.variations

    assert {:ok, _} =
             Registry.claim_instance(character.id, first.id, "user-a", %{
               display_name: "A",
               character_name: character.name,
               variation_name: first.name
             })

    still_available =
      Enum.any?(rest, fn variation ->
        Stock.remaining(character.id, variation.id) > 0
      end)

    assert still_available
    assert Stock.character_remaining(character.id) > 0
  end

  test "stats report sealed-case inventory instead of vanished characters" do
    assert {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    variation = hd(character.variations)

    before = Gacha.stats()
    assert before.remaining_collectibles > 0

    assert {:ok, _} =
             Registry.claim_instance(character.id, variation.id, "stats-user", %{
               display_name: "Stats",
               character_name: character.name,
               variation_name: variation.name
             })

    after_stats = Gacha.stats()
    assert after_stats.remaining_collectibles == before.remaining_collectibles - 1

    card =
      Enum.find(after_stats.characters, &(&1.id == character.id))

    assert card.remaining == card.capacity - 1
    refute card.exhausted
  end
end
