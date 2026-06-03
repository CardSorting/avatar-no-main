defmodule AvatarBackend.Batches.GachaRarity do
  @moduledoc """
  Assigns gacha rarity tiers (UR / SSR / SR / R) to collection batch jobs at creation time.

  Tiers can be set per style edit, via a job-level `rarityFeatures` plan, or inferred from
  set size when omitted (matching the public collection UI heuristics).
  """

  @tiers ~w(ur ssr sr r)

  @tier_aliases %{
    "ur" => "ur",
    "ssr" => "ssr",
    "sr" => "sr",
    "r" => "r",
    "legendary" => "ur",
    "ultra" => "ur",
    "ultra rare" => "ur",
    "main" => "ur",
    "super rare" => "ssr",
    "superrare" => "ssr",
    "rare" => "sr",
    "uncommon" => "sr",
    "common" => "r"
  }

  @doc "Valid gacha tier strings."
  def tiers, do: @tiers

  @doc "Normalizes a tier string or returns `{:error, :invalid_rarity_features}`."
  def normalize_tier(nil), do: {:ok, nil}

  def normalize_tier(tier) when is_binary(tier) do
    key = tier |> String.trim() |> String.downcase()

    cond do
      key in @tiers -> {:ok, key}
      Map.has_key?(@tier_aliases, key) -> {:ok, Map.fetch!(@tier_aliases, key)}
      true -> {:error, :invalid_rarity_features}
    end
  end

  def normalize_tier(_), do: {:error, :invalid_rarity_features}

  @doc """
  Reads `gachaTier`, `rarityTier`, or nested `rarityFeatures.tier` from a map.
  """
  def tier_from_map(map) when is_map(map) do
    value =
      Map.get(map, "gachaTier") || Map.get(map, :gacha_tier) ||
        Map.get(map, "rarityTier") || Map.get(map, :rarity_tier) ||
        nested_tier(map)

    normalize_tier(value)
  end

  def tier_from_map(_), do: {:ok, nil}

  defp nested_tier(map) do
    case Map.get(map, "rarityFeatures") || Map.get(map, :rarity_features) do
      features when is_map(features) ->
        Map.get(features, "tier") || Map.get(features, :tier)

      _ ->
        nil
    end
  end

  @doc """
  Normalizes a collection rarity plan:

      %{
        "baseTier" => "ur",
        "variantTiers" => ["ssr", "sr", "r"],
        "defaultVariantTier" => "r",
        "byStyleId" => %{"neon_rim" => "ssr"}
      }
  """
  def normalize_features(nil), do: {:ok, nil}

  def normalize_features(features) when is_map(features) do
    with {:ok, base_tier} <- normalize_optional_plan_tier(features, "baseTier", :base_tier),
         {:ok, default_variant} <-
           normalize_optional_plan_tier(features, "defaultVariantTier", :default_variant_tier),
         {:ok, variant_tiers} <- normalize_variant_tiers(features),
         {:ok, by_style_id} <- normalize_by_style_id(features) do
      if base_tier || default_variant || variant_tiers != [] || map_size(by_style_id) > 0 do
        {:ok,
         %{
           base_tier: base_tier || "ur",
           default_variant_tier: default_variant || "r",
           variant_tiers: variant_tiers,
           by_style_id: by_style_id
         }}
      else
        {:ok, nil}
      end
    end
  end

  def normalize_features(_), do: {:error, :invalid_rarity_features}

  defp normalize_optional_plan_tier(features, string_key, atom_key) do
    value = Map.get(features, string_key) || Map.get(features, atom_key)

    case value do
      nil -> {:ok, nil}
      tier -> normalize_tier(tier)
    end
  end

  defp normalize_variant_tiers(features) do
    list =
      Map.get(features, "variantTiers") || Map.get(features, :variant_tiers) ||
        Map.get(features, "variantGachaTiers") || Map.get(features, :variant_gacha_tiers)

    case list do
      nil ->
        {:ok, []}

      tiers when is_list(tiers) ->
        Enum.reduce_while(tiers, {:ok, []}, fn tier, {:ok, acc} ->
          case normalize_tier(tier) do
            {:ok, nil} -> {:halt, {:error, :invalid_rarity_features}}
            {:ok, normalized} -> {:cont, {:ok, acc ++ [normalized]}}
            {:error, reason} -> {:halt, {:error, reason}}
          end
        end)

      _ ->
        {:error, :invalid_rarity_features}
    end
  end

  defp normalize_by_style_id(features) do
    map =
      Map.get(features, "byStyleId") || Map.get(features, :by_style_id) ||
        Map.get(features, "styleTiers") || Map.get(features, :style_tiers)

    case map do
      nil ->
        {:ok, %{}}

      style_map when is_map(style_map) ->
        Enum.reduce_while(style_map, {:ok, %{}}, fn {style_id, tier}, {:ok, acc} ->
          style_id = to_string(style_id)

          with {:ok, normalized} <- normalize_tier(tier),
               true <- normalized != nil,
               true <- String.trim(style_id) != "" do
            {:cont, {:ok, Map.put(acc, style_id, normalized)}}
          else
            _ -> {:halt, {:error, :invalid_rarity_features}}
          end
        end)

      _ ->
        {:error, :invalid_rarity_features}
    end
  end

  @doc "Applies resolved tiers onto base and edit jobs for one avatar collection."
  def assign_collection_jobs(base_job, edit_jobs, spec) when is_map(spec) do
    features = Map.get(spec, :rarity_features)
    style_edits = Map.get(spec, :style_edits) || []
    jobs_by_style_id = Map.new(edit_jobs, fn job -> {job.style_id, job} end)
    variant_count = length(edit_jobs)

    base_tier =
      spec
      |> Map.get(:gacha_tier)
      |> base_tier_fallback(features)

    base = %{base_job | gacha_tier: base_tier}

    edits =
      cond do
        style_edits != [] ->
          Enum.map(Enum.with_index(style_edits, 1), fn {edit, ordinal} ->
            job = Map.fetch!(jobs_by_style_id, edit.id)
            tier = resolve_edit_tier(edit, job, ordinal, variant_count, features)
            %{job | gacha_tier: tier}
          end)

        true ->
          Enum.map(Enum.with_index(edit_jobs, 1), fn {job, ordinal} ->
            tier = resolve_edit_tier(nil, job, ordinal, variant_count, features)
            %{job | gacha_tier: tier}
          end)
      end

    {base, edits}
  end

  defp base_tier_fallback(nil, %{base_tier: tier}), do: tier
  defp base_tier_fallback(nil, _), do: "ur"
  defp base_tier_fallback(tier, _), do: tier

  defp resolve_edit_tier(edit, job, ordinal, variant_count, features) do
    explicit =
      cond do
        edit && Map.get(edit, :gacha_tier) -> Map.get(edit, :gacha_tier)
        job.gacha_tier -> job.gacha_tier
        true -> nil
      end

    cond do
      explicit ->
        explicit

      features && job.style_id && Map.has_key?(features.by_style_id, job.style_id) ->
        Map.fetch!(features.by_style_id, job.style_id)

      features && features.variant_tiers != [] ->
        Enum.at(features.variant_tiers, ordinal - 1) ||
          features.default_variant_tier

      true ->
        auto_variant_tier(ordinal, variant_count)
    end
  end

  @doc "Default variant tier from set size (matches `publicCollectionCollectibles.ts`)."
  def auto_variant_tier(_ordinal, 0), do: "r"

  def auto_variant_tier(ordinal, variant_count) do
    cond do
      variant_count <= 1 -> "ssr"
      ordinal <= 1 -> "ssr"
      variant_count <= 4 -> "sr"
      ordinal <= max(1, ceil_div(variant_count * 25, 100)) -> "sr"
      true -> "r"
    end
  end

  defp ceil_div(numerator, denominator) do
    div(numerator + denominator - 1, denominator)
  end

  @doc "Extracts `rarityFeatures` from a recipe or job map."
  def rarity_features_from(map) when is_map(map) do
    Map.get(map, "rarityFeatures") || Map.get(map, :rarity_features)
  end

  def rarity_features_from(_), do: nil

  @doc "Merges optional `gacha_tier` from a source map onto a style-edit map."
  def put_edit_tier(edit, source) when is_map(edit) and is_map(source) do
    case tier_from_map(source) do
      {:ok, nil} -> {:ok, edit}
      {:ok, tier} -> {:ok, Map.put(edit, :gacha_tier, tier)}
      {:error, reason} -> {:error, reason}
    end
  end

  def put_edit_tier(edit, _source), do: {:ok, edit}
end
