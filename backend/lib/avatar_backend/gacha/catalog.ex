defmodule AvatarBackend.Gacha.Catalog do
  @min_variations_per_character 8

  @moduledoc """
  Loads the gacha index and discovers character manifests from
  `priv/gacha/characters/**/*.json`.

  Each base character must expose at least eight style variations. Variations
  default from `index.json` but can be narrowed or extended per character via
  `variationIds` or inline `variations`.

  Collectibles are unique `(character_id, variation_id)` pairs.
  """

  @index_name "index.json"
  @character_glob "characters/**/*.json"

  @type variation :: %{
          id: String.t(),
          name: String.t(),
          recipe: map()
        }

  @type character_meta :: %{
          id: String.t(),
          name: String.t(),
          category: String.t(),
          manifest_path: String.t(),
          image_path: String.t(),
          variations: [variation()]
        }

  @type character :: character_meta() | %{reference_image: String.t()}

  @type index :: %{
          model: String.t(),
          categories: [map()],
          variations: [variation()],
          characters: [character_meta()]
        }

  def min_variations_per_character, do: @min_variations_per_character

  @doc "Builds the global collectible id for a character + variation pair."
  def collectible_id(character_id, variation_id)
      when is_binary(character_id) and is_binary(variation_id) do
    character_id <> "::" <> variation_id
  end

  @doc "Splits a collectible id back into `{character_id, variation_id}`."
  def parse_collectible_id(collectible_id) when is_binary(collectible_id) do
    case String.split(collectible_id, "::", parts: 2) do
      [character_id, variation_id] -> {:ok, character_id, variation_id}
      _ -> :error
    end
  end

  @doc "Loads index metadata and all character manifests without image bytes."
  def load_index do
    with {:ok, json} <- read_json(Path.join(gacha_dir(), @index_name)),
         {:ok, index} <- normalize_index(json),
         {:ok, characters} <- discover_characters(index.variations) do
      {:ok, %{index | characters: characters}}
    else
      {:error, reason} when is_atom(reason) -> {:error, reason}
      {:error, %Jason.DecodeError{}} -> {:error, :invalid_catalog}
      _ -> {:error, :catalog_not_found}
    end
  end

  @doc "Loads a single character manifest plus its reference image data URL."
  def load_character(%{manifest_path: manifest_path} = meta) do
    with {:ok, json} <- read_json(manifest_path),
         {:ok, index} <- load_index(),
         {:ok, character} <- normalize_character_entry(json, manifest_path, index.variations),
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

  @doc "Returns pool stats for the LiveView."
  def stats(claimed_ids \\ MapSet.new()) when is_struct(claimed_ids, MapSet) do
    case load_index() do
      {:ok, index} ->
        all_collectibles =
          for character <- index.characters,
              variation <- character.variations do
            collectible_id(character.id, variation.id)
          end

        remaining =
          all_collectibles
          |> Enum.reject(&MapSet.member?(claimed_ids, &1))
          |> length()

        categories =
          index.categories
          |> Enum.map(fn category ->
            category_id = category["id"] || category[:id]

            category_collectibles =
              index.characters
              |> Enum.filter(&(&1.category == category_id))
              |> Enum.flat_map(fn character ->
                Enum.map(character.variations, &collectible_id(character.id, &1.id))
              end)

            %{
              id: category_id,
              name: category["name"] || category[:name],
              total: length(category_collectibles),
              remaining:
                category_collectibles
                |> Enum.reject(&MapSet.member?(claimed_ids, &1))
                |> length(),
              characters: length(Enum.filter(index.characters, &(&1.category == category_id))),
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
          total_collectibles: length(all_collectibles),
          remaining_collectibles: remaining,
          collected_collectibles: length(all_collectibles) - remaining,
          categories: categories
        }

      {:error, _} ->
        %{
          total_characters: 0,
          variations_per_character: 0,
          total_collectibles: 0,
          remaining_collectibles: 0,
          collected_collectibles: 0,
          categories: []
        }
    end
  end

  def gacha_dir do
    Application.app_dir(:avatar_backend, "priv/gacha")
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

    with {:ok, variations} <- normalize_variations(raw_variations),
         :ok <- ensure_min_variations(variations, :index) do
      {:ok, %{model: model, categories: categories, variations: variations, characters: []}}
    end
  end

  defp discover_characters(index_variations) do
    pattern = Path.join(gacha_dir(), @character_glob)

    characters =
      pattern
      |> Path.wildcard()
      |> Enum.sort()
      |> Enum.reduce_while([], fn manifest_path, acc ->
        case read_json(manifest_path) do
          {:ok, json} ->
            case normalize_character_entry(json, manifest_path, index_variations) do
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

  defp normalize_character_entry(json, manifest_path, index_variations) do
    id = Map.get(json, "id")
    name = Map.get(json, "name")
    category = Map.get(json, "category")
    image = Map.get(json, "image")

    with true <- is_binary(id) and is_binary(name) and is_binary(category) and is_binary(image),
         manifest_dir = Path.dirname(manifest_path),
         image_path = Path.expand(image, manifest_dir),
         {:ok, variations} <- resolve_character_variations(json, index_variations),
         :ok <- ensure_min_variations(variations, id) do
      {:ok,
       %{
         id: String.trim(id),
         name: String.trim(name),
         category: String.trim(category),
         manifest_path: manifest_path,
         image_path: image_path,
         variations: variations
       }}
    else
      false -> {:error, :invalid_catalog}
      {:error, reason} -> {:error, reason}
    end
  end

  defp resolve_character_variations(json, index_variations) do
    cond do
      is_list(Map.get(json, "variations")) ->
        normalize_variations(Map.get(json, "variations"))

      is_list(Map.get(json, "variationIds")) ->
        lookup_variations(Map.get(json, "variationIds"), index_variations)

      true ->
        {:ok, index_variations}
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

  defp normalize_variations(variations) when is_list(variations) do
    variations
    |> Enum.reduce_while({:ok, []}, fn entry, {:ok, acc} ->
      case normalize_variation(entry) do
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

  defp normalize_variations(_), do: {:error, :invalid_catalog}

  defp normalize_variation(%{"id" => id, "name" => name} = entry)
       when is_binary(id) and is_binary(name) do
    recipe = Map.get(entry, "recipe") || %{}

    if is_map(recipe) do
      {:ok, %{id: String.trim(id), name: String.trim(name), recipe: recipe}}
    else
      {:error, :invalid_catalog}
    end
  end

  defp normalize_variation(_), do: {:error, :invalid_catalog}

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
