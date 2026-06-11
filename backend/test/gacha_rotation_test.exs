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

  test "banner lists all character collections" do
    assert {:ok, banner} = Rotation.current_banner()
    assert {:ok, index} = Catalog.load_index()
    assert length(banner.characters) == length(index.characters)
    assert length(banner.active_character_ids) == length(banner.characters)
    assert banner.headline == "Character Collections"
    assert banner.cycle_label == "All collections"
    assert banner.upcoming == []
    assert banner.waiting == []
    assert banner.schedule == []
  end

  test "characters are marked live or sold out" do
    assert {:ok, banner} = Rotation.current_banner()

    assert Enum.all?(banner.characters, &(&1.status in ["live", "sold_out"]))

    assert Enum.all?(banner.characters, fn character ->
             case character.status do
               "live" -> character.status_label == "Available"
               "sold_out" -> character.status_label == "Sold out"
             end
           end)
  end

  test "filter_available_slots does not restrict pulls" do
    all_slots = Stock.available_slots()

    filtered =
      Stock.available_slots()
      |> Rotation.filter_available_slots()

    assert filtered == all_slots
  end

  test "pulls work from any collection with stock" do
    assert {:ok, banner} = Rotation.current_banner()
    assert length(banner.active_character_ids) > 0
    assert {:ok, _} = Gacha.create_pull("catalog-user")
  end

  test "rotation_banner exposes pull summary" do
    assert {:ok, banner} = Gacha.rotation_banner()
    assert is_map(banner.pull_summary)
    assert is_boolean(banner.pull_summary.can_pull)
    assert is_binary(banner.pull_summary.odds_label)
    assert banner.pool_summary.featured_slots >= 0
    assert banner.pool_summary.off_rotation_slots == 0
  end

  test "presenter emits API-friendly keys" do
    assert {:ok, banner} = Gacha.rotation_banner()
    json = AvatarBackend.Gacha.Presenter.rotation_banner(banner)
    assert json["cycleIndex"] == 0
    assert json["pullSummary"]["canPull"] == banner.pull_summary.can_pull
    assert json["poolSummary"]["featuredSlots"] == banner.pool_summary.featured_slots
    assert json["poolSummary"]["offRotationSlots"] == 0
  end

  test "portrait_url returns path when image exists" do
    {:ok, index} = Catalog.load_index()

    case Enum.find(index.characters, &Catalog.portrait_available?/1) do
      nil -> :ok
      meta -> assert Catalog.portrait_url(meta) =~ "/gacha/characters/"
    end
  end
end
