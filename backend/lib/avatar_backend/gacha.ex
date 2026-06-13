defmodule AvatarBackend.Gacha do
  @moduledoc """
  Gacha lootbox pulls using sealed booster-case inventory per base character.

  Each character ships a sealed case (default: 6 boxes × 36 packs × 10 cards =
  2,160 pulls). Opening a pack mints a unique owned instance and only depletes
  stock — the character stays in the pool until the case is exhausted.
  """

  alias AvatarBackend.{Avatar, Batches, Credits}
  alias AvatarBackend.CollectionCatalog
  alias AvatarBackend.CollectionRecipes
  alias AvatarBackend.Gacha.{
    Activity,
    Catalog,
    Collector,
    Pity,
    Pool,
    Spark,
    SrFloor,
    Pulls,
    Registry,
    Rotation,
    Stock,
    Watchlist
  }

  @doc "Returns sealed-case pool stats for the UI."
  def stats, do: Catalog.stats()

  @doc "Credit cost to open one forge pack (matches the catalog generation model)."
  def pack_cost do
    case Catalog.load_index() do
      {:ok, index} -> Avatar.credit_cost("generate", index.model)
      _ -> Avatar.credit_cost("generate", nil)
    end
  end

  @doc "Returns the full character collection catalog with stock status."
  def rotation_banner, do: Rotation.current_banner()

  @doc "Loads forge page context in one pass (stats, banner, portrait urls)."
  def forge_context(uid \\ nil) do
    stats = stats()
    banner = rotation_banner() |> unwrap_banner()
    portraits = portrait_urls_map()

    %{
      stats: stats,
      banner: banner,
      portrait_urls: portraits,
      collection_catalog: CollectionCatalog.stats(),
      rate_table: Pool.rate_table(),
      pity: if(uid, do: Pity.summary(uid), else: nil),
      spark: if(uid, do: Spark.summary(uid), else: nil),
      sr_floor: if(uid, do: SrFloor.summary(uid), else: nil),
      welfare: if(uid, do: welfare_summary(uid), else: nil),
      watchlist: watchlist_context(uid, banner)
    }
  end

  @doc "Toggles a watched character for banner alerts."
  def toggle_watch(uid, character_id), do: Watchlist.toggle(uid, character_id)

  @doc "Whether a character is on the user's watchlist."
  def watching?(uid, character_id), do: Watchlist.watched?(uid, character_id)

  @doc "Watchlist entries enriched with rotation status."
  def watchlist_entries(uid), do: Watchlist.entries_for(uid)

  @doc "Watched characters currently on the featured banner."
  def watchlist_featured_alerts(uid, banner), do: Watchlist.featured_alerts(uid, banner)

  @doc "Unread watchlist notifications for the active banner cycle."
  def watchlist_notifications(uid, banner), do: Watchlist.pending_notifications(uid, banner)

  @doc "Marks banner notifications as seen for this cycle."
  def acknowledge_watchlist_banner(uid, cycle_index),
    do: Watchlist.acknowledge_banner(uid, cycle_index)

  @doc "Recent community pulls for discovery feeds."
  def recent_pulls(limit \\ 8), do: Activity.recent_pulls(limit)

  @doc "Live counters for landing and forge surfaces."
  def live_stats, do: Activity.live_stats()

  @doc "Per-user pity summary for the featured banner."
  def pity_summary(uid) when is_binary(uid), do: Pity.summary(uid)

  @doc "Per-user spark welfare summary."
  def spark_summary(uid) when is_binary(uid), do: Spark.summary(uid)

  @doc "Per-user SR+ floor welfare summary."
  def sr_floor_summary(uid) when is_binary(uid), do: SrFloor.summary(uid)

  @doc "Combined welfare track (pity + spark + sr floor) for forge UI."
  def welfare_summary(uid) when is_binary(uid) do
    %{
      pity: Pity.summary(uid),
      spark: Spark.summary(uid),
      sr_floor: SrFloor.summary(uid)
    }
  end

  @doc "Normalized rarity rate table for UI disclosure."
  def rate_table, do: Pool.rate_table()

  defp watchlist_context(nil, _banner), do: %{ids: [], entries: [], featured_count: 0, notifications: []}

  defp watchlist_context(uid, banner) when is_map(banner) do
    entries = Watchlist.entries_for(uid)

    %{
      ids: Watchlist.list(uid),
      entries: entries,
      featured_count: Enum.count(entries, & &1.featured_now),
      notifications: Watchlist.pending_notifications(uid, banner)
    }
  end

  defp watchlist_context(uid, _) do
    %{
      ids: Watchlist.list(uid),
      entries: Watchlist.entries_for(uid),
      featured_count: 0,
      notifications: []
    }
  end

  defp unwrap_banner({:ok, banner}), do: banner
  defp unwrap_banner(_), do: nil

  defp portrait_urls_map do
    case Catalog.load_index() do
      {:ok, %{characters: characters}} ->
        Map.new(characters, fn meta -> {meta.id, Catalog.portrait_url(meta)} end)

      _ ->
        %{}
    end
  end

  @doc "Lists collectibles that have been successfully claimed."
  def collection(owner_uid \\ nil) do
    case owner_uid do
      uid when is_binary(uid) ->
        case AvatarBackend.Marketplace.list_collection(uid) do
          {:ok, entries} -> Enum.map(entries, &collection_entry/1)
          _ -> Registry.list_collected(uid)
        end

      _ ->
        Registry.list_collected(nil)
    end
  end

  defp collection_entry(%{} = entry) do
    status = entry["listingStatus"] || "owned"

    %{
      collectible_id: entry["collectibleId"],
      character_id: entry["characterId"],
      variation_id: entry["variationId"],
      display_name: entry["displayName"],
      character_name: entry["characterName"],
      variation_name: entry["variationName"],
      image_url: entry["imageUrl"],
      listing_status: listing_status(status),
      listing_status_label: entry["listingStatusLabel"] || status,
      action_label: entry["actionLabel"],
      auction_id: entry["auctionId"],
      listing_path: entry["listingPath"],
      batch_id: entry["batchId"],
      batch_path: entry["batchPath"],
      collected_at: parse_collected_at(entry["collectedAt"])
    }
  end

  defp listing_status("listed"), do: :listed
  defp listing_status("generating"), do: :generating
  defp listing_status(_), do: :owned

  defp parse_collected_at(value) when is_binary(value) do
    case DateTime.from_iso8601(value) do
      {:ok, dt, _} -> dt
      _ -> nil
    end
  end

  defp parse_collected_at(_), do: nil

  @doc "Dry-run roll from remaining case stock without claiming."
  def roll do
    with {:ok, index} <- Catalog.load_index(),
         {:ok, character_meta, variation, _pull_meta} <- pick_pair(index),
         {:ok, character} <- Catalog.load_character(character_meta) do
      {:ok, build_pull(character, variation)}
    end
  end

  @doc """
  Consumes case stock, mints an owned instance, charges pack credits, creates a
  one-job batch, and watches it to finalize or release when the batch ends.
  """
  def create_pull(uid) when is_binary(uid) do
    with {:ok, index} <- Catalog.load_index(),
         cost = pack_cost(),
         :ok <- ensure_pack_affordable(uid, cost),
         {:ok, character_meta, variation, pull_meta} <- pick_pair(index, uid),
         pull = build_pull_meta(character_meta, variation),
         {:ok, charge} <- charge_pack_credits(uid, pull.pull_id, index.model, cost) do
      case finalize_pull(uid, index, character_meta, variation, pull_meta, pull, charge) do
        {:ok, result} -> {:ok, result}
        {:error, _reason} = error ->
          refund_pack_credits(uid, charge)
          error
      end
    end
  end

  defp finalize_pull(uid, index, character_meta, variation, pull_meta, pull, _charge) do
    with :ok <- Pity.record_pull(uid, pull_meta.tier),
         _spark = Spark.record_pull(uid, pull_meta.tier),
         _sr_floor = SrFloor.record_pull(uid, pull_meta.tier),
         {:ok, instance_id} <-
           Registry.claim_instance(character_meta.id, variation.id, uid, %{
             display_name: pull.display_name,
             character_name: character_meta.name,
             variation_name: variation.name,
             gacha_tier: pull_meta.tier
           }),
         {:ok, character} <- Catalog.load_character(character_meta),
         pull =
           pull
           |> Map.put(:character, character)
           |> Map.put(:collectible_id, instance_id)
           |> Map.put(:gacha_tier, pull_meta.tier)
           |> Map.put(:pity, Pity.summary(uid))
           |> Map.put(:spark, Spark.summary(uid))
           |> Map.put(:sr_floor, SrFloor.summary(uid)),
         spec = job_spec(pull, index.model),
         limits = Batches.batch_limits_for_user(uid),
         {:ok, batch} <-
           create_batch(uid, spec, character.reference_image, limits, instance_id, pull) do
      {:ok, %{batch: batch, pull: pull}}
    else
      {:error, :sold_out} = sold_out ->
        sold_out

      {:error, reason} ->
        {:error, reason}
    end
  end

  defp ensure_pack_affordable(_uid, cost) when is_integer(cost) and cost <= 0, do: :ok

  defp ensure_pack_affordable(uid, cost) when is_binary(uid) and is_integer(cost) do
    case Credits.get_user_credits(uid, nil) do
      {:ok, %{credits_remaining: balance}} when balance >= cost -> :ok
      {:ok, _} -> {:error, :insufficient_credits}
      {:error, reason} -> {:error, reason}
    end
  end

  defp charge_pack_credits(_uid, _pull_id, _model, cost) when is_integer(cost) and cost <= 0 do
    {:ok, nil}
  end

  defp charge_pack_credits(uid, pull_id, model, cost)
       when is_binary(uid) and is_binary(pull_id) and is_integer(cost) and cost > 0 do
    case Credits.spend_credits(uid, nil, cost, model, pull_id, "forge_pull") do
      {:ok, _} -> {:ok, %{pull_id: pull_id, cost: cost}}
      {:error, reason} -> {:error, reason}
    end
  end

  @doc "Refunds pack credits when image generation fails after a charged pull."
  def refund_failed_pull(batch_id) when is_binary(batch_id) do
    case Pulls.get(batch_id) do
      %{pull_id: pull_id, cost: cost, user_id: uid}
      when is_binary(uid) and is_binary(pull_id) and is_integer(cost) and cost > 0 ->
        refund_pack_credits(uid, %{pull_id: pull_id, cost: cost})

      _ ->
        :ok
    end
  end

  defp refund_pack_credits(_uid, nil), do: :ok

  defp refund_pack_credits(uid, %{pull_id: pull_id, cost: cost})
       when is_binary(uid) and is_binary(pull_id) and is_integer(cost) and cost > 0 do
    Credits.refund_credits(uid, nil, cost, pull_id)
    :ok
  end

  @doc "Human-facing title for a pull, e.g. \"Cipher Nine — Neon Arcade Runner\"."
  def display_name(%{character: %{name: character}, variation: %{name: variation}}) do
    "#{character} — #{variation}"
  end

  def display_name(%{character: %{name: character}, recipe: %{name: variation}}) do
    "#{character} — #{variation}"
  end

  def display_name(%{display_name: name}) when is_binary(name), do: name

  defp create_batch(uid, spec, reference_image, limits, instance_id, pull) do
    case Batches.create_batch(uid, [spec], %{
           limits: limits,
           reference_image: reference_image
         }) do
      {:ok, batch} = ok ->
        :ok = Registry.attach_batch(instance_id, batch.id)
        Collector.watch(batch.id)

        Pulls.put(batch.id, %{
          pull_id: pull.pull_id,
          user_id: uid,
          cost: pack_cost(),
          collectible_id: instance_id,
          character: %{id: pull.character.id, name: pull.character.name},
          variation: %{id: pull.variation.id, name: pull.variation.name},
          display_name: pull.display_name
        })

        ok

      {:error, _reason} = error ->
        Registry.release_collectible(instance_id)
        error
    end
  end

  defp pick_pair(index, uid \\ nil) do
    available = Stock.available_slots()

    if available == [] do
      {:error, :sold_out}
    else
      ctx = banner_context()

      Pool.pick(index, available,
        uid: uid,
        featured_category: ctx.category,
        spotlight_character_id: ctx.spotlight_id
      )
    end
  end

  defp banner_context do
    case Rotation.current_banner() do
      {:ok, banner} ->
        %{
          category: Map.get(banner, :featured_category),
          spotlight_id: Map.get(banner, :spotlight_character_id)
        }

      _ ->
        %{category: nil, spotlight_id: nil}
    end
  end

  defp build_pull_meta(character_meta, variation) do
    pull_id = "pull_" <> Base.encode16(:crypto.strong_rand_bytes(6), case: :lower)

    pull = %{
      pull_id: pull_id,
      character: character_meta,
      variation: variation
    }

    pull
    |> Map.put(:display_name, display_name(pull))
    |> Map.put(:template_id, Catalog.template_id(character_meta.id, variation.id))
  end

  defp build_pull(character, variation) do
    build_pull_meta(character, variation) |> Map.put(:character, character)
  end

  defp job_spec(pull, model) do
    recipe = CollectionRecipes.variation_recipe(pull.variation)

    prompt =
      CollectionRecipes.recipe_to_prompt(
        pull.variation.name,
        recipe,
        pull.character.name
      )

    spec = %{"prompt" => prompt, "model" => model}

    case Map.get(recipe, "gachaTier") || Map.get(recipe, :gacha_tier) do
      tier when is_binary(tier) -> Map.put(spec, "gachaTier", tier)
      _ -> spec
    end
  end
end
