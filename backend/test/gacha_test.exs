defmodule AvatarBackend.GachaTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Gacha
  alias AvatarBackend.Gacha.{Catalog, Pulls, Registry}

  setup do
    Registry.reset()
    :ok
  end

  test "each base character has at least eight variations" do
    assert {:ok, index} = Catalog.load_index()

    for character <- index.characters do
      assert length(character.variations) >= Catalog.min_variations_per_character()
    end

    assert length(index.variations) >= Catalog.min_variations_per_character()
  end

  test "index loads categories and character manifests without images" do
    assert {:ok, index} = Catalog.load_index()
    assert length(index.characters) == 9
    assert length(index.variations) == 8
    assert length(index.categories) == 3
    refute Map.has_key?(hd(index.characters), :reference_image)
  end

  test "load_character loads reference image lazily" do
    assert {:ok, index} = Catalog.load_index()
    character_meta = hd(index.characters)
    assert {:ok, character} = Catalog.load_character(character_meta)
    assert String.starts_with?(character.reference_image, "data:image/")
    assert length(character.variations) >= 8
  end

  test "roll only considers unclaimed collectibles" do
    assert {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    variation = hd(character.variations)
    collectible_id = Catalog.collectible_id(character.id, variation.id)

    :ok =
      Registry.claim(collectible_id, "other-user", %{
        display_name: "Test",
        character_name: character.name,
        variation_name: variation.name
      })

    assert {:ok, pull} = Gacha.roll()
    refute pull.collectible_id == collectible_id
  end

  test "create_pull claims a collectible globally" do
    uid = Application.get_env(:avatar_backend, :user_id, "local")

    assert {:ok, %{batch: batch, pull: pull}} = Gacha.create_pull(uid)
    assert batch.total_jobs == 1
    assert is_binary(pull.display_name)
    assert is_binary(pull.collectible_id)
    refute pull.collectible_id in Registry.available_collectible_ids()

    stored = Pulls.get(batch.id)
    assert stored.display_name == pull.display_name
    assert stored.variation.name == pull.variation.name
  end

  test "another pull cannot claim the same character variation" do
    assert {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    variation = hd(character.variations)
    collectible_id = Catalog.collectible_id(character.id, variation.id)

    :ok =
      Registry.claim(collectible_id, "user-a", %{
        display_name: "A",
        character_name: character.name,
        variation_name: variation.name
      })

    refute collectible_id in Registry.available_collectible_ids()
  end

  test "different variations of the same base can still be claimed" do
    assert {:ok, index} = Catalog.load_index()
    character = hd(index.characters)
    [first | rest] = character.variations
    first_id = Catalog.collectible_id(character.id, first.id)

    :ok =
      Registry.claim(first_id, "user-a", %{
        display_name: "A",
        character_name: character.name,
        variation_name: first.name
      })

    still_available =
      Enum.any?(rest, fn variation ->
        Catalog.collectible_id(character.id, variation.id) in Registry.available_collectible_ids()
      end)

    assert still_available
  end

end
