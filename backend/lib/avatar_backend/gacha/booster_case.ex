defmodule AvatarBackend.Gacha.BoosterCase do
  @moduledoc """
  Sealed booster-case inventory for each base character.

  Mirrors standard English Pokémon product math:

      6 booster boxes per case
      × 36 packs per box
      × 10 cards per pack
      = 216 packs and 2,160 cards per case

  Each character stays in the gacha pool until its sealed case is fully opened.
  Variations are print runs inside the case (default: equal copies per variation).
  """
  @type t :: %{
          boxes_per_case: pos_integer(),
          packs_per_box: pos_integer(),
          cards_per_pack: pos_integer()
        }

  @standard %{
    boxes_per_case: 6,
    packs_per_box: 36,
    cards_per_pack: 10
  }

  @doc "Standard sealed-case dimensions from product math."
  def standard, do: @standard

  @doc "Returns configured booster-case dimensions when the app is fully started."
  def configured do
    Application.get_env(:avatar_backend, :gacha_booster_case, @standard)
    |> normalize_map()
  end

  @doc "Total card pulls in one sealed case for a character."
  def total_pulls(case \\ @standard) do
    case.boxes_per_case * case.packs_per_box * case.cards_per_pack
  end

  @doc "Total sealed packs in one case."
  def total_packs(case \\ @standard) do
    case.boxes_per_case * case.packs_per_box
  end

  @doc "Parses booster-case config from index.json or a character manifest."
  def resolve(json) when is_map(json) do
    json
    |> Map.get("boosterCase", Map.get(json, "booster_case"))
    |> case do
      %{} = config -> normalize_map(config)
      _ -> @standard
    end
  end

  @doc "Default copies of a variation inside one character case."
  def default_copies_per_variation(variation_count, case \\ @standard) when variation_count > 0 do
    div(total_pulls(case), variation_count)
  end

  @doc "Resolves copies for a variation from recipe printRun or even split."
  def copies_per_variation(variation, variation_count, case \\ @standard) do
    copies =
      variation
      |> Map.get(:recipe, %{})
      |> print_run_copies()

    cond do
      is_integer(copies) and copies > 0 -> copies
      variation_count > 0 -> default_copies_per_variation(variation_count, case)
      true -> total_pulls(case)
    end
  end

  @doc "Human-readable case breakdown for UI copy."
  def describe(case \\ @standard) do
    %{
      boxes_per_case: case.boxes_per_case,
      packs_per_box: case.packs_per_box,
      cards_per_pack: case.cards_per_pack,
      total_packs: total_packs(case),
      total_cards: total_pulls(case)
    }
  end

  defp print_run_copies(recipe) when is_map(recipe) do
    print_run = Map.get(recipe, "printRun") || Map.get(recipe, :printRun) || %{}

    Map.get(print_run, "copiesPerCase") ||
      Map.get(print_run, :copiesPerCase) ||
      Map.get(print_run, "copies_per_case") ||
      Map.get(print_run, :copies_per_case)
  end

  defp normalize_map(config) when is_map(config) do
    %{
      boxes_per_case:
        int(config, "boxesPerCase") || int(config, "boxes_per_case") || int(config, :boxes_per_case) ||
          @standard.boxes_per_case,
      packs_per_box:
        int(config, "packsPerBox") || int(config, "packs_per_box") || int(config, :packs_per_box) ||
          @standard.packs_per_box,
      cards_per_pack:
        int(config, "cardsPerPack") || int(config, "cards_per_pack") || int(config, :cards_per_pack) ||
          @standard.cards_per_pack
    }
  end

  defp int(map, key) do
    case Map.get(map, key) do
      value when is_integer(value) and value > 0 -> value
      value when is_binary(value) ->
        case Integer.parse(value) do
          {parsed, ""} when parsed > 0 -> parsed
          _ -> nil
        end

      _ ->
        nil
    end
  end
end
