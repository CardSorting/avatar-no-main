defmodule AvatarBackend.Gacha do
  @moduledoc """
  Gacha lootbox pulls with globally unique collectible ownership.

  Each base character ships with at least eight style variations. A pull claims one
  uncollected `(character, variation)` pair for a single user.
  """

  alias AvatarBackend.Batches
  alias AvatarBackend.CollectionRecipes
  alias AvatarBackend.Gacha.{Catalog, Collector, Pulls, Registry}

  @doc "Returns catalog and pool stats for the UI."
  def stats do
    Catalog.stats(Registry.claimed_collectible_ids())
  end

  @doc "Lists collectibles that have been successfully claimed."
  def collection(owner_uid \\ nil) do
    Registry.list_collected(owner_uid)
  end

  @doc "Dry-run roll from the remaining collectible pool without claiming."
  def roll do
    with {:ok, index} <- Catalog.load_index(),
         {:ok, character_meta, variation} <-
           pick_pair(index, Registry.available_collectible_ids()),
         {:ok, character} <- Catalog.load_character(character_meta) do
      {:ok, build_pull(character, variation)}
    end
  end

  @doc """
  Claims an available collectible, creates a one-job batch, and watches it to
  finalize or release the claim when the batch ends.
  """
  def create_pull(uid) when is_binary(uid) do
    with {:ok, index} <- Catalog.load_index(),
         {:ok, character_meta, variation} <-
           pick_pair(index, Registry.available_collectible_ids()),
         collectible_id = Catalog.collectible_id(character_meta.id, variation.id),
         pull = build_pull_meta(character_meta, variation),
         :ok <-
           Registry.claim(collectible_id, uid, %{
             display_name: pull.display_name,
             character_name: character_meta.name,
             variation_name: variation.name
           }),
         {:ok, character} <- Catalog.load_character(character_meta),
         pull = %{pull | character: character, collectible_id: collectible_id},
         spec = job_spec(pull, index.model),
         limits = Batches.batch_limits_for_user(uid),
         {:ok, batch} <-
           create_batch(uid, spec, character.reference_image, limits, collectible_id, pull) do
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

  defp create_batch(uid, spec, reference_image, limits, collectible_id, pull) do
    case Batches.create_batch(uid, [spec], %{
           limits: limits,
           reference_image: reference_image
         }) do
      {:ok, batch} = ok ->
        :ok = Registry.attach_batch(collectible_id, batch.id)
        Collector.watch(batch.id)

        Pulls.put(batch.id, %{
          pull_id: pull.pull_id,
          collectible_id: collectible_id,
          character: %{id: pull.character.id, name: pull.character.name},
          variation: %{id: pull.variation.id, name: pull.variation.name},
          display_name: pull.display_name
        })

        ok

      {:error, _reason} = error ->
        Registry.release_collectible(collectible_id)
        error
    end
  end

  defp pick_pair(_index, available_ids) when available_ids == [] do
    {:error, :sold_out}
  end

  defp pick_pair(index, available_ids) do
    available = MapSet.new(available_ids)

    pool =
      for character <- index.characters,
          variation <- character.variations,
          collectible_id = Catalog.collectible_id(character.id, variation.id),
          MapSet.member?(available, collectible_id),
          do: {character, variation}

    if pool == [] do
      {:error, :sold_out}
    else
      {character_meta, variation} = Enum.random(pool)
      {:ok, character_meta, variation}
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
    |> Map.put(:collectible_id, Catalog.collectible_id(character_meta.id, variation.id))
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
