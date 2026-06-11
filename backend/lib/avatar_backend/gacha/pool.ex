defmodule AvatarBackend.Gacha.Pool do
  @moduledoc """
  Weighted gacha pool selection mirroring industry banner strategy:

  - **Rarity weights** — UR/SSR/SR/R slots use configurable relative weights (not equal odds).
  - **Featured rate-up** — archetype + ascended prints on the active category banner get a boost.
  - **Soft pity** — UR/SSR weights scale up as the user approaches hard pity thresholds.
  - **Hard pity** — guarantees SSR+ or UR from remaining featured stock when thresholds are hit.
  - **Stock caps** — exhausted print-run slots are removed from the pool (sealed-case scarcity).
  """

  alias AvatarBackend.Gacha.{Catalog, Pity, Registry, Spark, SrFloor}

  @default_tier_weights %{
    "ur" => 100,
    "ssr" => 400,
    "sr" => 1_500,
    "r" => 8_000
  }

  @featured_variations ~w(archetype ascended mythic)

  @doc "Relative pull weights per rarity tier (before pity / rate-up modifiers)."
  def tier_weights do
    Application.get_env(:avatar_backend, :gacha_tier_weights, @default_tier_weights)
  end

  @doc "Normalized percentage rates for UI disclosure (sums to ~100)."
  def rate_table do
    weights = tier_weights()
    total = Enum.sum(Map.values(weights))

    weights
    |> Map.new(fn {tier, weight} -> {tier, Float.round(weight / total * 100, 2)} end)
    |> Map.put(:label, rate_table_label(weights, total))
  end

  @doc """
  Picks a `(character_meta, variation)` pair from available stock slots.

  Options:
    * `:uid` — user id for pity tracking
    * `:featured_category` — active collection category slug for rate-up
    * `:spotlight_character_id` — featured spotlight character (50/50-style rate-up)
  """
  def pick(index, available_slots, opts \\ []) when is_list(available_slots) do
    uid = Keyword.get(opts, :uid)
    featured_category = Keyword.get(opts, :featured_category)
    spotlight_character_id = Keyword.get(opts, :spotlight_character_id)
    pity = Pity.get(uid)

    entries =
      build_entries(index, available_slots, featured_category, spotlight_character_id, pity, uid)

    cond do
      entries == [] ->
        {:error, :sold_out}

      true ->
        pick_opts = [
          uid: uid,
          spotlight_character_id: spotlight_character_id
        ]

        entry = select_entry(entries, pity, pick_opts)
        {:ok, entry.character_meta, entry.variation, pull_meta(entry, pity, uid)}
    end
  end

  @doc "Computes approximate tier percentages from weighted slot entries."
  def effective_rates(entries) when is_list(entries) do
    total = Enum.sum(Enum.map(entries, & &1.weight))

    if total == 0 do
      %{slot_count: 0}
    else
      rates =
        entries
        |> Enum.group_by(& &1.tier)
        |> Map.new(fn {tier, group} ->
          weight = Enum.sum(Enum.map(group, & &1.weight))
          {tier, Float.round(weight / total * 100, 2)}
        end)

      Map.merge(rates, %{slot_count: length(entries)})
    end
  end

  @doc "Builds weighted slot entries for preview / odds calculators."
  def preview_slots(index, available_slots, opts \\ []) when is_list(available_slots) do
    featured_category = Keyword.get(opts, :featured_category)
    spotlight_character_id = Keyword.get(opts, :spotlight_character_id)
    pity = Pity.get(Keyword.get(opts, :uid))

    build_entries(
      index,
      available_slots,
      featured_category,
      spotlight_character_id,
      pity,
      Keyword.get(opts, :uid)
    )
  end

  defp select_entry(entries, pity, opts) do
    uid = Keyword.get(opts, :uid)

    cond do
      Spark.guarantee_active?(uid) ->
        pick_from_tier(entries, "ssr", opts) || weighted_pick(entries)

      Pity.forced_tier(pity) == "ur" ->
        pick_from_tier(entries, "ur", opts) || weighted_pick(entries)

      Pity.forced_tier(pity) == "ssr" ->
        pick_from_tier(entries, "ssr", opts) || weighted_pick(entries)

      SrFloor.guarantee_active?(uid) ->
        pick_sr_plus(entries, opts) || weighted_pick(entries)

      true ->
        weighted_pick(entries)
    end
  end

  defp pick_sr_plus(entries, opts) do
    entries
    |> Enum.filter(&(&1.tier in ["ur", "ssr", "sr"]))
    |> maybe_spotlight_anchor(opts)
    |> weighted_pick()
  end

  defp pick_from_tier(entries, "ur", opts) do
    entries
    |> Enum.filter(&(&1.tier == "ur"))
    |> maybe_spotlight_anchor(opts)
    |> weighted_pick()
    |> case do
      nil -> pick_from_tier(entries, "ssr", opts)
      entry -> entry
    end
  end

  defp pick_from_tier(entries, "ssr", opts) do
    entries
    |> Enum.filter(&(&1.tier in ["ur", "ssr"]))
    |> maybe_spotlight_anchor(opts)
    |> weighted_pick()
    |> case do
      nil -> pick_highest_tier(entries)
      entry -> entry
    end
  end

  defp pick_highest_tier(entries) do
    entries
    |> Enum.sort_by(&tier_rank(&1.tier))
    |> List.first()
  end

  defp build_entries(index, available_slots, featured_category, spotlight_character_id, pity, uid) do
    character_index =
      index.characters
      |> Map.new(fn character -> {character.id, character} end)

    roster_mult = category_roster_multiplier(featured_category, uid, character_index)

    available_slots
    |> Enum.flat_map(fn {character_id, variation_id} ->
      case Map.get(character_index, character_id) do
        %{category: category} = character_meta ->
          case Enum.find(character_meta.variations, &(&1.id == variation_id)) do
            nil ->
              []

            variation ->
              [
                %{
                  character_meta: character_meta,
                  variation: variation,
                  tier: variation_tier(variation),
                  category: category,
                  character_id: character_id,
                  weight:
                    slot_weight(
                      variation,
                      category,
                      featured_category,
                      spotlight_character_id,
                      character_id,
                      pity,
                      uid,
                      roster_mult
                    )
                }
              ]
          end

        _ ->
          []
      end
    end)
    |> Enum.filter(&(&1.weight > 0))
  end

  defp slot_weight(
         variation,
         category,
         featured_category,
         spotlight_character_id,
         character_id,
         pity,
         uid,
         roster_mult
       ) do
    tier = variation_tier(variation)
    base = Map.get(tier_weights(), tier, Map.get(tier_weights(), "r", 8_000))
    featured_boost = featured_rate_boost(variation, category, featured_category)
    spotlight_boost = spotlight_rate_boost(character_id, spotlight_character_id)
    masterwork_boost = masterwork_rate_boost(variation, category, featured_category)
    pity_multiplier = Pity.weight_multiplier(pity, tier)
    novelty = novelty_boost(character_id, variation.id, uid)
    completion = character_completion_boost(character_id, uid)
    duplicate = duplicate_dampening(tier, character_id, variation.id, uid)
    signature_chase = signature_chase_boost(variation, character_id, spotlight_character_id, uid)
    ascension_chase = ascension_chase_boost(variation, character_id, uid)

    max(
      trunc(
        base * featured_boost * spotlight_boost * masterwork_boost * pity_multiplier * novelty *
          completion * roster_mult * duplicate * signature_chase * ascension_chase
      ),
      1
    )
  end

  defp signature_chase_boost(variation, character_id, spotlight_id, uid)
       when is_binary(uid) and is_binary(spotlight_id) and spotlight_id != "" and
              character_id == spotlight_id do
    archetype_template = Catalog.template_id(character_id, "archetype")
    kind = variant_kind(variation)

    if (variation.id == "archetype" or kind == "spotlight") and
         not MapSet.member?(Registry.owned_template_ids(uid), archetype_template) do
      Application.get_env(:avatar_backend, :gacha_signature_chase_boost, 1.4)
    else
      1.0
    end
  end

  defp signature_chase_boost(_variation, _character_id, _spotlight_id, _uid), do: 1.0

  defp ascension_chase_boost(variation, character_id, uid)
       when is_binary(uid) and variation.id in ["ascended", "mythic"] do
    owned = Registry.owned_template_ids(uid)
    archetype = Catalog.template_id(character_id, "archetype")
    ascended = Catalog.template_id(character_id, "ascended")

    if MapSet.member?(owned, archetype) and not MapSet.member?(owned, ascended) do
      Application.get_env(:avatar_backend, :gacha_ascension_chase_boost, 1.25)
    else
      1.0
    end
  end

  defp ascension_chase_boost(_variation, _character_id, _uid), do: 1.0

  defp category_roster_multiplier(_featured_category, nil, _character_index), do: 1.0

  defp category_roster_multiplier(featured_category, uid, character_index)
       when is_binary(featured_category) and featured_category != "" do
    owned = Registry.owned_character_ids(uid)

    category_characters =
      character_index
      |> Map.values()
      |> Enum.filter(&(Map.get(&1, :category) == featured_category))
      |> Enum.map(& &1.id)
      |> Enum.uniq()

    if category_characters != [] and
         not Enum.any?(category_characters, &MapSet.member?(owned, &1)) do
      Application.get_env(:avatar_backend, :gacha_category_roster_boost, 1.15)
    else
      1.0
    end
  end

  defp category_roster_multiplier(_featured_category, _uid, _character_index), do: 1.0

  defp duplicate_dampening("r", character_id, variation_id, uid) when is_binary(uid) do
    template = Catalog.template_id(character_id, variation_id)

    if MapSet.member?(Registry.owned_template_ids(uid), template) do
      Application.get_env(:avatar_backend, :gacha_duplicate_dampening, 0.85)
    else
      1.0
    end
  end

  defp duplicate_dampening(_tier, _character_id, _variation_id, _uid), do: 1.0

  defp character_completion_boost(_character_id, nil), do: 1.0

  defp character_completion_boost(character_id, uid) do
    multiplier = Application.get_env(:avatar_backend, :gacha_character_completion_boost, 1.25)

    if MapSet.member?(Registry.owned_character_ids(uid), character_id) do
      1.0
    else
      multiplier
    end
  end

  defp maybe_spotlight_anchor(entries, opts) do
    spotlight_id = Keyword.get(opts, :spotlight_character_id)

    if is_binary(spotlight_id) and spotlight_id != "" do
      spotlight_entries = Enum.filter(entries, &(&1.character_id == spotlight_id))

      if spotlight_entries != [] and :rand.uniform(100) <= spotlight_pity_anchor_percent() do
        spotlight_entries
      else
        entries
      end
    else
      entries
    end
  end

  defp novelty_boost(_character_id, _variation_id, nil), do: 1.0

  defp novelty_boost(character_id, variation_id, uid) do
    multiplier = Application.get_env(:avatar_backend, :gacha_novelty_boost, 1.2)
    template = Catalog.template_id(character_id, variation_id)

    if MapSet.member?(Registry.owned_template_ids(uid), template) do
      1.0
    else
      multiplier
    end
  end

  defp spotlight_pity_anchor_percent do
    trunc(Application.get_env(:avatar_backend, :gacha_spotlight_pity_anchor, 0.5) * 100)
  end

  defp featured_rate_boost(variation, category, featured_category)
       when is_binary(featured_category) and featured_category != "" do
    on_banner? = category == featured_category
    signature? = variation.id in @featured_variations
    kind = variant_kind(variation)

    cond do
      on_banner? and variation.id == "mythic" -> featured_rate_up_multiplier() * 1.5
      on_banner? and signature? -> featured_rate_up_multiplier()
      on_banner? and kind == "spotlight" -> featured_rate_up_multiplier() * 1.35
      on_banner? and kind == "category_accent" -> featured_rate_up_multiplier() * 1.2
      on_banner? and kind == "category_r_accent" -> featured_rate_up_multiplier() * 1.1
      on_banner? and kind in ["sr_print", "r_print"] -> 1.05
      on_banner? -> 1.1
      true -> 1.0
    end
  end

  defp featured_rate_boost(_variation, _category, _featured_category), do: 1.0

  defp spotlight_rate_boost(character_id, spotlight_id)
       when is_binary(spotlight_id) and spotlight_id != "" and character_id == spotlight_id do
    Application.get_env(:avatar_backend, :gacha_spotlight_rate_up, 1.75)
  end

  defp spotlight_rate_boost(_character_id, _spotlight_id), do: 1.0

  defp masterwork_rate_boost(variation, category, featured_category)
       when is_binary(featured_category) and featured_category != "" do
    if variation.id == "mythic" and category == featured_category, do: 1.25, else: 1.0
  end

  defp masterwork_rate_boost(_variation, _category, _featured_category), do: 1.0

  defp featured_rate_up_multiplier do
    Application.get_env(:avatar_backend, :gacha_featured_rate_up, 2.0)
  end

  defp variant_kind(variation) do
    recipe = Map.get(variation, :recipe, %{})

    Map.get(recipe, "variantKind") || Map.get(recipe, :variant_kind)
  end

  defp variation_tier(variation) do
    recipe = Map.get(variation, :recipe, %{})

    tier =
      Map.get(recipe, "gachaTier") || Map.get(recipe, :gacha_tier) ||
        Map.get(recipe, "rarityTier") || Map.get(recipe, :rarity_tier)

    case tier do
      tier when is_binary(tier) -> String.downcase(tier)
      _ -> "r"
    end
  end

  defp weighted_pick([]), do: nil

  defp weighted_pick(entries) do
    total = Enum.sum(Enum.map(entries, & &1.weight))
    roll = :rand.uniform(max(total, 1))

    entries
    |> Enum.reduce_while(0, fn entry, acc ->
      if roll <= acc + entry.weight, do: {:halt, entry}, else: {:cont, acc + entry.weight}
    end)
    |> case do
      %{} = entry -> entry
      _ -> hd(entries)
    end
  end

  defp pull_meta(entry, pity, uid) do
    %{
      tier: entry.tier,
      variation_id: entry.variation.id,
      character_id: entry.character_id,
      category: entry.category,
      pity_before: pity,
      spark_guarantee: Spark.guarantee_active?(uid),
      sr_floor_guarantee: SrFloor.guarantee_active?(uid),
      hard_pity_ssr: Pity.forced_tier(pity) == "ssr",
      hard_pity_ur: Pity.forced_tier(pity) == "ur"
    }
  end

  defp rate_table_label(weights, total) do
    parts =
      weights
      |> Enum.sort_by(fn {tier, _} -> tier_rank(tier) end)
      |> Enum.map(fn {tier, weight} ->
        pct = Float.round(weight / total * 100, 1)
        "#{String.upcase(tier)} #{pct}%"
      end)

    Enum.join(parts, " · ")
  end

  defp tier_rank("ur"), do: 0
  defp tier_rank("ssr"), do: 1
  defp tier_rank("sr"), do: 2
  defp tier_rank(_), do: 3
end
