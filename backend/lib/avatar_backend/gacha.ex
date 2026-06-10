defmodule AvatarBackend.Gacha do
  @moduledoc """
  Gacha lootbox pulls using sealed booster-case inventory per base character.

  Each character ships a sealed case (default: 6 boxes × 36 packs × 10 cards =
  2,160 pulls). Opening a pack mints a unique owned instance and only depletes
  stock — the character stays in the pool until the case is exhausted.
  """

  alias AvatarBackend.Batches
  alias AvatarBackend.CollectionRecipes
  alias AvatarBackend.Gacha.{Catalog, Collector, Pulls, Registry, Rotation, Stock}

  @doc "Returns sealed-case pool stats for the UI."
  def stats, do: Catalog.stats()

  @doc "Returns the active timed character banner cycle (3 collections per rotation)."
  def rotation_banner, do: Rotation.current_banner()

  @doc "Lists collectibles that have been successfully claimed."
  def collection(owner_uid \\ nil) do
    Registry.list_collected(owner_uid)
  end

  @doc "Dry-run roll from remaining case stock without claiming."
  def roll do
    with {:ok, index} <- Catalog.load_index(),
         {:ok, character_meta, variation} <- pick_pair(index),
         {:ok, character} <- Catalog.load_character(character_meta) do
      {:ok, build_pull(character, variation)}
    end
  end

  @doc """
  Consumes case stock, mints an owned instance, creates a one-job batch, and
  watches it to finalize or release when the batch ends.
  """
  def create_pull(uid) when is_binary(uid) do
    with {:ok, index} <- Catalog.load_index(),
         {:ok, character_meta, variation} <- pick_pair(index),
         pull = build_pull_meta(character_meta, variation),
         {:ok, instance_id} <-
           Registry.claim_instance(character_meta.id, variation.id, uid, %{
             display_name: pull.display_name,
             character_name: character_meta.name,
             variation_name: variation.name
           }),
         {:ok, character} <- Catalog.load_character(character_meta),
         pull =
           pull
           |> Map.put(:character, character)
           |> Map.put(:collectible_id, instance_id),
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

  defp pick_pair(index) do
    available =
      Stock.available_slots()
      |> Rotation.filter_available_slots()

    cond do
      available == [] and Stock.available_slots() != [] ->
        {:error, :rotation_exhausted}

      available == [] ->
        {:error, :sold_out}

      true ->
        pick_from_slots(index, available)
    end
  end

  defp pick_from_slots(index, available) do
    {character_id, variation_id} = Enum.random(available)

    with %{} = character_meta <- Enum.find(index.characters, &(&1.id == character_id)),
         %{} = variation <- Enum.find(character_meta.variations, &(&1.id == variation_id)) do
      {:ok, character_meta, variation}
    else
      _ -> {:error, :sold_out}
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
    prompt =
      CollectionRecipes.recipe_to_prompt(
        pull.variation.name,
        pull.variation.recipe,
        pull.character.name
      )

    %{"prompt" => prompt, "model" => model}
  end
end
