defmodule AvatarBackend.GachaRotationTest do
  use ExUnit.Case, async: false

  alias AvatarBackend.Gacha
  alias AvatarBackend.Gacha.{Catalog, Pity, Registry, Rotation, Spark, SrFloor, Stock, Watchlist}

  setup do
    Stock.reset()
    Registry.reset()
    Pity.reset()
    Spark.reset()
    SrFloor.reset()
    Watchlist.reset()
    :ok
  end

  test "banner features up to three characters from one category per cycle" do
    assert {:ok, banner} = Rotation.current_banner()
    assert length(banner.characters) in 1..3
    assert banner.per_cycle == 3
    assert banner.cycle_total >= 3
    assert banner.seconds_remaining > 0
    assert is_binary(banner.time_remaining_label)
    assert length(banner.active_character_ids) == length(banner.characters)
    assert banner.featured_category != nil
    assert banner.headline == "Limited-Time Banner"
    assert banner.cycle_label =~ "Banner"
  end

  test "banner includes countdown parts and upcoming preview" do
    assert {:ok, banner} = Rotation.current_banner()
    assert %{days: _, hours: _, minutes: _, seconds: _} = banner.time_remaining
    assert length(banner.upcoming) in 1..3
    assert Enum.all?(banner.upcoming, &(&1.status == "upcoming"))
    assert length(banner.schedule) == banner.cycle_total
    assert Enum.count(banner.schedule, & &1.active) == 1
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

    exhaust_featured_pool()

    if off_rotation_id do
      assert Stock.character_remaining(off_rotation_id) > 0
      assert {:error, :rotation_exhausted} = Gacha.create_pull("rotation-user")

      assert {:ok, exhausted_banner} = Rotation.current_banner()
      assert exhausted_banner.pull_summary.can_pull == false
      assert exhausted_banner.pool_summary.off_rotation_slots > 0
      assert exhausted_banner.pull_summary.status_label =~ "other collections"
    end
  end

  test "rotation_banner exposes cycle expiry metadata and pull summary" do
    assert {:ok, banner} = Gacha.rotation_banner()
    assert banner.ends_at
    assert banner.starts_at
    assert banner.cycle_index >= 0
    assert is_map(banner.pull_summary)
    assert is_boolean(banner.pull_summary.can_pull)
    assert is_binary(banner.pull_summary.odds_label)
    assert is_binary(banner.upcoming_starts_label)
    assert banner.pool_summary.featured_slots >= 0
  end

  test "presenter emits API-friendly keys" do
    assert {:ok, banner} = Gacha.rotation_banner()
    json = AvatarBackend.Gacha.Presenter.rotation_banner(banner)
    assert json["cycleIndex"] == banner.cycle_index
    assert json["pullSummary"]["canPull"] == banner.pull_summary.can_pull
    assert json["poolSummary"]["featuredSlots"] == banner.pool_summary.featured_slots
  end

  test "portrait_url returns path when image exists" do
    {:ok, index} = Catalog.load_index()

    case Enum.find(index.characters, &Catalog.portrait_available?/1) do
      nil -> :ok
      meta -> assert Catalog.portrait_url(meta) =~ "/gacha/characters/"
    end
  end

  defp exhaust_featured_pool do
    if Rotation.featured_pool_slots() > 0 do
      assert {:ok, banner} = Rotation.current_banner()

      for character_id <- banner.active_character_ids do
        exhaust_character(character_id)
      end

      exhaust_featured_pool()
    end
  end

  defp exhaust_character(character_id) do
    {:ok, index} = Catalog.load_index()
    character = Enum.find(index.characters, &(&1.id == character_id))

    for variation <- character.variations do
      exhaust_variation(character_id, character, variation)
    end
  end

  defp exhaust_variation(character_id, character, variation) do
    case Registry.claim_instance(character_id, variation.id, "exhaust-#{variation.id}", %{
           display_name: "X",
           character_name: character.name,
           variation_name: variation.name
         }) do
      {:ok, _} -> exhaust_variation(character_id, character, variation)
      {:error, :sold_out} -> :ok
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
