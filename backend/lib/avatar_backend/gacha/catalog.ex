defmodule AvatarBackend.Gacha.Catalog do
  @min_variations_per_character 8

  @moduledoc """
  Loads the gacha index and discovers character manifests from
  `priv/gacha/characters/**/*.json`.

  Each base character must expose at least eight style variations. Variations
  default from `index.json` but can be narrowed or extended per character via
  `variationIds` or inline `variations`.

  Each character ships as a sealed booster case (default: 6 boxes × 36 packs ×
  10 cards = 2,160 pulls). Variations are print runs inside that case.
  """

  @index_name "index.json"
  @character_index_name "character-index.json"
  @character_glob "characters/**/*.json"
  @variations_suffix ".variations.json"
  @index_cache_key {__MODULE__, :index_cache}

  @type variation :: %{
          id: String.t(),
          name: String.t(),
          recipe: map(),
          copies_per_case: pos_integer()
        }

  @type character_meta :: %{
          id: String.t(),
          name: String.t(),
          category: String.t(),
          manifest_path: String.t(),
          image_path: String.t(),
          booster_case: AvatarBackend.Gacha.BoosterCase.t(),
          variations: [variation()]
        }

  @type character :: character_meta() | %{reference_image: String.t()}

  @type index :: %{
          model: String.t(),
          categories: [map()],
          variations: [variation()],
          booster_case: AvatarBackend.Gacha.BoosterCase.t(),
          characters: [character_meta()]
        }

  def min_variations_per_character, do: @min_variations_per_character

  alias AvatarBackend.Gacha.{Blueprint, BoosterCase, RecipeBuilder, Stock}

  @doc "Template key for a character + variation print run inside a case."
  def template_id(character_id, variation_id)
      when is_binary(character_id) and is_binary(variation_id) do
    character_id <> "::" <> variation_id
  end

  @doc "Backward-compatible alias for template ids."
  def collectible_id(character_id, variation_id),
    do: template_id(character_id, variation_id)

  @doc "Splits a template id back into `{character_id, variation_id}`."
  def parse_collectible_id(collectible_id) when is_binary(collectible_id) do
    case String.split(collectible_id, "::", parts: 2) do
      [character_id, variation_id] -> {:ok, character_id, variation_id}
      _ -> :error
    end
  end

  @doc "Loads index metadata and all character manifests without image bytes."
  def load_index do
    mtime = catalog_mtime()

    case :persistent_term.get(@index_cache_key, :missing) do
      {^mtime, index} ->
        {:ok, index}

      _ ->
        case load_index_uncached() do
          {:ok, index} = ok ->
            :persistent_term.put(@index_cache_key, {mtime, index})
            ok

          error ->
            error
        end
    end
  end

  @doc false
  def index_variation_defaults do
    index_defaults()
  end

  @doc "Loads a single character manifest plus its reference image data URL."
  def load_character(%{manifest_path: manifest_path} = meta) do
    with {:ok, json} <- read_json(manifest_path),
         {:ok, defaults} <- index_defaults(),
         {:ok, character} <-
           normalize_character_entry(
             json,
             manifest_path,
             defaults.variations,
             defaults.booster_case,
             full_variations: true
           ),
         {:ok, reference_image} <- load_reference_image(character.image_path) do
      {:ok, Map.merge(meta, %{reference_image: reference_image})}
    end
  end

  def load_character(character_id) when is_binary(character_id) do
    with {:ok, index} <- load_index() do
      case Enum.find(index.characters, &(&1.id == character_id)) do
        nil -> {:error, :character_not_found}
        meta -> load_character(meta)
      end
    end
  end

  @doc "Lists every collectible `{collectible_id, character, variation}` in the catalog."
  def list_collectibles do
    with {:ok, index} <- load_index() do
      collectibles =
        for character <- index.characters,
            variation <- character.variations do
          %{
            collectible_id: collectible_id(character.id, variation.id),
            character_id: character.id,
            variation_id: variation.id,
            character: character,
            variation: variation
          }
        end

      {:ok, collectibles}
    end
  end

  @doc "Returns sealed-case pool stats for the LiveView."
  def stats do
    case load_index() do
      {:ok, index} ->
        case_info = BoosterCase.describe(index.booster_case)

        characters =
          Enum.map(index.characters, fn character ->
            capacity = Stock.character_capacity(character.id)
            remaining = Stock.character_remaining(character.id)

            %{
              id: character.id,
              name: character.name,
              category: character.category,
              capacity: capacity,
              remaining: remaining,
              opened: capacity - remaining,
              packs_remaining: div(remaining, case_info.cards_per_pack),
              packs_total: case_info.total_packs,
              exhausted: remaining == 0
            }
          end)

        total_capacity = Enum.map(characters, & &1.capacity) |> Enum.sum()
        total_remaining = Enum.map(characters, & &1.remaining) |> Enum.sum()

        categories =
          index.categories
          |> Enum.map(fn category ->
            category_id = category["id"] || category[:id]

            category_characters =
              Enum.filter(characters, &(&1.category == category_id))

            %{
              id: category_id,
              name: category["name"] || category[:name],
              description: category["description"] || category[:description],
              collection: category["collection"] == true or category[:collection] == true,
              total: Enum.map(category_characters, & &1.capacity) |> Enum.sum(),
              remaining: Enum.map(category_characters, & &1.remaining) |> Enum.sum(),
              characters: length(category_characters),
              variations_per_character:
                index.characters
                |> Enum.find(&(&1.category == category_id))
                |> case do
                  nil -> 0
                  character -> length(character.variations)
                end
            }
          end)

        %{
          total_characters: length(index.characters),
          variations_per_character: variations_per_character(index.characters),
          booster_case: case_info,
          total_collectibles: total_capacity,
          remaining_collectibles: total_remaining,
          collected_collectibles: total_capacity - total_remaining,
          characters: characters,
          categories: categories
        }

      {:error, _} ->
        %{
          total_characters: 0,
          variations_per_character: 0,
          booster_case: BoosterCase.describe(BoosterCase.standard()),
          total_collectibles: 0,
          remaining_collectibles: 0,
          collected_collectibles: 0,
          characters: [],
          categories: []
        }
    end
  end

  def gacha_dir do
    Application.app_dir(:avatar_backend, "priv/gacha")
  end

  @doc "Public URL for a character portrait when the reference image exists."
  def portrait_url(%{id: id} = meta) when is_binary(id) do
    if portrait_available?(meta), do: "/gacha/characters/#{id}/portrait", else: nil
  end

  @doc "Whether the character reference portrait is available on disk."
  def portrait_available?(%{image_path: path}) when is_binary(path), do: File.exists?(path)
  def portrait_available?(_), do: false

  @doc "Absolute filesystem path for a character portrait, if present."
  def portrait_path(%{image_path: path}) when is_binary(path) do
    if File.exists?(path), do: {:ok, path}, else: {:error, :not_found}
  end

  def portrait_path(character_id) when is_binary(character_id) do
    with {:ok, index} <- load_index(),
         %{image_path: path} <- Enum.find(index.characters, &(&1.id == character_id)),
         true <- portrait_available?(%{image_path: path}) do
      {:ok, path}
    else
      _ -> {:error, :not_found}
    end
  end

  defp index_defaults do
    with {:ok, json} <- read_json(Path.join(gacha_dir(), @index_name)),
         {:ok, index} <- normalize_index(json) do
      {:ok, %{variations: index.variations, booster_case: index.booster_case}}
    end
  end

  defp variations_per_character(characters) do
    case characters do
      [] -> 0
      list -> Enum.min(Enum.map(list, &length(&1.variations)))
    end
  end

  defp normalize_index(json) do
    model = Map.get(json, "model") || "google/gemini-2.5-flash-image"
    categories = Map.get(json, "categories") || []
    raw_variations = Map.get(json, "variations") || Map.get(json, "recipes") || []

    booster_case = BoosterCase.resolve(json)

    with {:ok, variations} <- normalize_variations(raw_variations, booster_case),
         :ok <- ensure_min_variations(variations, :index) do
      {:ok,
       %{
         model: model,
         categories: categories,
         variations: variations,
         booster_case: booster_case,
         characters: []
       }}
    end
  end

  defp load_index_uncached do
    with {:ok, json} <- read_json(Path.join(gacha_dir(), @index_name)),
         {:ok, index} <- normalize_index(json),
         {:ok, characters} <- discover_characters(index.variations, index.booster_case) do
      {:ok, %{index | characters: characters}}
    else
      {:error, reason} when is_atom(reason) -> {:error, reason}
      {:error, %Jason.DecodeError{}} -> {:error, :invalid_catalog}
      _ -> {:error, :catalog_not_found}
    end
  end

  defp catalog_mtime do
    [@index_name, @character_index_name]
    |> Enum.map(&Path.join(gacha_dir(), &1))
    |> Enum.reduce(0, fn path, acc ->
      case File.stat(path) do
        {:ok, %{mtime: mtime}} ->
          max(acc, :calendar.datetime_to_gregorian_seconds(mtime))

        _ ->
          acc
      end
    end)
  end

  defp discover_characters(index_variations, default_booster_case) do
    character_index_path = Path.join(gacha_dir(), @character_index_name)

    case File.read(character_index_path) do
      {:ok, body} ->
        case Jason.decode(body) do
          {:ok, %{"characters" => entries}} when is_list(entries) and entries != [] ->
            discover_from_character_index(entries, index_variations, default_booster_case)

          _ ->
            discover_characters_wildcard(index_variations, default_booster_case)
        end

      _ ->
        discover_characters_wildcard(index_variations, default_booster_case)
    end
  end

  defp discover_from_character_index(entries, index_variations, default_booster_case) do
    entries
    |> Enum.reduce_while({:ok, []}, fn entry, {:ok, acc} ->
      case character_meta_from_index_entry(entry, index_variations, default_booster_case) do
        {:ok, character} -> {:cont, {:ok, [character | acc]}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, list} -> {:ok, Enum.reverse(list)}
      error -> error
    end
  end

  defp character_meta_from_index_entry(entry, index_variations, default_booster_case) do
    id = Map.get(entry, "id")
    name = Map.get(entry, "name")
    category = Map.get(entry, "category")
    image = Map.get(entry, "image")
    manifest_rel = Map.get(entry, "manifestPath")

    manifest_path = Path.join(gacha_dir(), manifest_rel)
    manifest_dir = Path.dirname(manifest_path)
    image_path = Path.expand(image, manifest_dir)

    variations =
      if Map.get(entry, "collection") == true and is_binary(Map.get(entry, "variationBlueprint")) do
        blueprint_id = Map.get(entry, "variationBlueprint")
        stubs = category_variation_stubs(blueprint_id, category, default_booster_case)
        personalize_variation_stubs(stubs, name)
      else
        index_variations
      end

    with true <- is_binary(id) and is_binary(name) and is_binary(category) and is_binary(image),
         :ok <- ensure_min_variations(variations, id) do
      {:ok,
       %{
         id: String.trim(id),
         name: String.trim(name),
         category: String.trim(category),
         manifest_path: manifest_path,
         image_path: image_path,
         booster_case: default_booster_case,
         variations: variations
       }}
    else
      false -> {:error, :invalid_catalog}
      {:error, reason} -> {:error, reason}
    end
  end

  defp category_variation_stubs(blueprint_id, category_id, booster_case) do
    cache_key = {__MODULE__, :category_stubs, blueprint_id, category_id, booster_case}

    case :persistent_term.get(cache_key, :missing) do
      stubs when is_list(stubs) ->
        stubs

      :missing ->
        stubs = build_category_variation_stubs(blueprint_id, category_id, booster_case)
        :persistent_term.put(cache_key, stubs)
        stubs
    end
  end

  defp build_category_variation_stubs(blueprint_id, category_id, booster_case) do
    with {:ok, blueprint} <- fetch_blueprint(blueprint_id),
         {:ok, category_blueprint} <- Blueprint.category_blueprint(blueprint, category_id) do
      slots = category_blueprint.slots
      variation_count = length(slots)

      Enum.map(slots, fn slot ->
        recipe = %{
          "gachaTier" => slot.gacha_tier,
          "variantKind" => slot.variant_kind,
          "collectionTier" => slot.collection_tier,
          "printRun" => %{"copiesPerCase" => slot.copies_per_case}
        }

        variation = %{
          id: slot.id,
          name: slot.id,
          recipe: recipe
        }

        copies = BoosterCase.copies_per_variation(variation, variation_count, booster_case)

        Map.put(variation, :copies_per_case, copies)
      end)
    else
      _ -> []
    end
  end

  defp personalize_variation_stubs(stubs, character_name) do
    Enum.map(stubs, fn stub ->
      Map.put(stub, :name, variation_name(character_name, stub.id))
    end)
  end

  defp discover_characters_wildcard(index_variations, default_booster_case) do
    pattern = Path.join(gacha_dir(), @character_glob)

    characters =
      pattern
      |> Path.wildcard()
      |> Enum.filter(&manifest_path?/1)
      |> Enum.sort()
      |> Enum.reduce_while([], fn manifest_path, acc ->
        case read_json(manifest_path) do
          {:ok, json} ->
            case normalize_character_entry(json, manifest_path, index_variations, default_booster_case) do
              {:ok, character} -> {:cont, [character | acc]}
              {:error, reason} -> {:halt, {:error, reason}}
            end

          {:error, reason} ->
            {:halt, {:error, reason}}
        end
      end)

    case characters do
      {:error, reason} -> {:error, reason}
      list when list == [] -> {:error, :empty_catalog}
      list -> {:ok, Enum.reverse(list)}
    end
  end

  defp manifest_path?(path) do
    String.ends_with?(path, @variations_suffix) == false
  end

  defp normalize_character_entry(json, manifest_path, index_variations, default_booster_case, opts \\ []) do
    full_variations? = Keyword.get(opts, :full_variations, false)
    id = Map.get(json, "id")
    name = Map.get(json, "name")
    category = Map.get(json, "category")
    image = Map.get(json, "image")

    resolved_case = BoosterCase.resolve(json)

    booster_case =
      if resolved_case == BoosterCase.standard(), do: default_booster_case, else: resolved_case

    with true <- is_binary(id) and is_binary(name) and is_binary(category) and is_binary(image),
         manifest_dir = Path.dirname(manifest_path),
         image_path = Path.expand(image, manifest_dir),
         {:ok, variations} <-
           resolve_character_variations(
             json,
             manifest_path,
             index_variations,
             booster_case,
             full_variations: full_variations?
           ),
         :ok <- ensure_min_variations(variations, id) do
      {:ok,
       %{
         id: String.trim(id),
         name: String.trim(name),
         category: String.trim(category),
         manifest_path: manifest_path,
         image_path: image_path,
         booster_case: booster_case,
         variations: variations
       }}
    else
      false -> {:error, :invalid_catalog}
      {:error, reason} -> {:error, reason}
    end
  end

  defp resolve_character_variations(json, manifest_path, index_variations, booster_case, opts \\ []) do
    full_variations? = Keyword.get(opts, :full_variations, false)
    blueprint_id = Map.get(json, "variationBlueprint")
    category_id = Map.get(json, "category")
    character_name = Map.get(json, "name")

    cond do
      is_list(Map.get(json, "variations")) ->
        normalize_variations(Map.get(json, "variations"), booster_case)

      is_binary(blueprint_id) and full_variations? ->
        expand_blueprint_variations(json, booster_case)

      is_binary(blueprint_id) and is_binary(category_id) ->
        stubs = category_variation_stubs(blueprint_id, category_id, booster_case)
        {:ok, personalize_variation_stubs(stubs, character_name)}

      is_binary(Map.get(json, "variationsFile")) ->
        load_variations_sidecar(manifest_path, Map.get(json, "variationsFile"), booster_case)

      is_list(Map.get(json, "variationIds")) ->
        lookup_variations(Map.get(json, "variationIds"), index_variations)

      true ->
        {:ok, index_variations}
    end
  end

  defp expand_blueprint_variations(json, booster_case) do
    blueprint_id = Map.get(json, "variationBlueprint")

    with {:ok, blueprint} <- fetch_blueprint(blueprint_id),
         {:ok, variations} <- RecipeBuilder.expand_variations(json, blueprint, booster_case) do
      {:ok, variations}
    end
  end

  defp fetch_blueprint(blueprint_id) do
    cache_key = {__MODULE__, :blueprint, blueprint_id}

    case :persistent_term.get(cache_key, :missing) do
      :missing ->
        case Blueprint.load(blueprint_id) do
          {:ok, blueprint} = ok ->
            :persistent_term.put(cache_key, blueprint)
            ok

          error ->
            error
        end

      blueprint ->
        {:ok, blueprint}
    end
  end

  defp variation_name(character_name, "archetype"), do: character_name
  defp variation_name(character_name, variation_id), do: "#{character_name} — #{variation_id}"

  defp load_variations_sidecar(manifest_path, variations_file, booster_case) do
    sidecar_path = Path.join(Path.dirname(manifest_path), variations_file)

    with {:ok, json} <- read_json(sidecar_path),
         variations when is_list(variations) <- Map.get(json, "variations") do
      normalize_variations(variations, booster_case)
    else
      _ -> {:error, :invalid_catalog}
    end
  end

  defp lookup_variations(ids, index_variations) when is_list(ids) do
    index_by_id = Map.new(index_variations, &{&1.id, &1})

    ids
    |> Enum.reduce_while({:ok, []}, fn id, {:ok, acc} ->
      case Map.fetch(index_by_id, id) do
        {:ok, variation} -> {:cont, {:ok, [variation | acc]}}
        :error -> {:halt, {:error, :unknown_variation}}
      end
    end)
    |> case do
      {:ok, list} -> {:ok, Enum.reverse(list)}
      error -> error
    end
  end

  defp normalize_variations(variations, booster_case) when is_list(variations) do
    variations
    |> Enum.reduce_while({:ok, []}, fn entry, {:ok, acc} ->
      case normalize_variation(entry, length(variations), booster_case) do
        {:ok, variation} -> {:cont, {:ok, [variation | acc]}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
    |> case do
      {:ok, list} ->
        reversed = Enum.reverse(list)
        unique = Enum.uniq_by(reversed, & &1.id)

        if length(unique) != length(reversed) do
          {:error, :duplicate_variation}
        else
          {:ok, unique}
        end

      error ->
        error
    end
  end

  defp normalize_variations(_, _), do: {:error, :invalid_catalog}

  defp normalize_variation(%{"id" => id, "name" => name} = entry, variation_count, booster_case)
       when is_binary(id) and is_binary(name) do
    recipe = Map.get(entry, "recipe") || %{}

    if is_map(recipe) do
      variation = %{
        id: String.trim(id),
        name: String.trim(name),
        recipe: recipe
      }

      copies = BoosterCase.copies_per_variation(variation, variation_count, booster_case)
      {:ok, Map.put(variation, :copies_per_case, copies)}
    else
      {:error, :invalid_catalog}
    end
  end

  defp normalize_variation(_, _, _), do: {:error, :invalid_catalog}

  defp ensure_min_variations(variations, subject) do
    if length(variations) >= @min_variations_per_character do
      :ok
    else
      {:error, {:insufficient_variations, subject, length(variations)}}
    end
  end

  defp load_reference_image(path) do
    case File.read(path) do
      {:ok, bytes} ->
        mime =
          case Path.extname(path) |> String.downcase() do
            ".jpg" -> "image/jpeg"
            ".jpeg" -> "image/jpeg"
            ".webp" -> "image/webp"
            _ -> "image/png"
          end

        {:ok, "data:#{mime};base64,#{Base.encode64(bytes)}"}

      {:error, _} ->
        {:error, :missing_character_image}
    end
  end

  defp read_json(path) do
    case File.read(path) do
      {:ok, body} -> Jason.decode(body)
      {:error, _} -> {:error, :catalog_not_found}
    end
  end
end
