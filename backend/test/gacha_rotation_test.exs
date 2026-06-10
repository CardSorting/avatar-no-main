defmodule AvatarBackend.GachaRotationTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Gacha
  alias AvatarBackend.Gacha.{Catalog, Registry, Rotation, Stock}

  setup do
    Stock.reset()
    Registry.reset()
    :ok
  end

  test "banner features exactly three characters per cycle" do
    assert {:ok, banner} = Rotation.current_banner()
    assert length(banner.characters) == 3
    assert banner.per_cycle == 3
    assert banner.cycle_total == 3
    assert banner.seconds_remaining > 0
    assert is_binary(banner.time_remaining_label)
    assert length(banner.active_character_ids) == 3
  end

  test "filter_available_slots limits pulls to the active rotation" do
    assert {:ok, banner} = Rotation.current_banner()
    active = MapSet.new(banner.active_character_ids)

    filtered =
      Stock.available_slots()
      |> Rotation.filter_available_slots()

    assert Enum.all?(filtered, fn {character_id, _} -> MapSet.member?(active, character_id) end)
  end

  test "pulls fail when featured rotation stock is gone but other cases remain" do
    assert {:ok, banner} = Rotation.current_banner()
    off_rotation_id = off_rotation_character_id(banner)

    for character <- banner.characters do
      exhaust_character(character.id)
    end

    if off_rotation_id do
      assert Stock.character_remaining(off_rotation_id) > 0
      assert {:error, :rotation_exhausted} = Gacha.create_pull("rotation-user")
    end
  end

  test "rotation_banner exposes cycle expiry metadata" do
    assert {:ok, banner} = Gacha.rotation_banner()
    assert banner.ends_at
    assert banner.starts_at
    assert banner.cycle_index >= 0
  end

  defp exhaust_character(character_id) do
    {:ok, index} = Catalog.load_index()
    character = Enum.find(index.characters, &(&1.id == character_id))

    for variation <- character.variations do
      case Registry.claim_instance(character_id, variation.id, "exhaust-#{variation.id}", %{
             display_name: "X",
             character_name: character.name,
             variation_name: variation.name
           }) do
        {:ok, _} -> :ok
        {:error, :sold_out} -> :ok
      end
    end
  end

  defp off_rotation_character_id(banner) do
    active = MapSet.new(banner.active_character_ids)

    {:ok, index} = Catalog.load_index()

    index.characters
    |> Enum.map(& &1.id)
    |> Enum.reject(&MapSet.member?(active, &1))
    |> List.first()
  end
end
