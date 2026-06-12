defmodule AvatarBackend.Gacha.Stock do
  @moduledoc """
  Tracks remaining print-run stock per `(character_id, variation_id)` slot.

  Characters remain pullable while any variation in their sealed case still has
  copies left — they do not vanish after a single opening.

  Collection characters seed from category aggregates plus blueprint templates.
  Individual variation slots materialize on first access so large catalogs stay
  fast to reset.
  """
  use GenServer

  alias AvatarBackend.Gacha.{Blueprint, BoosterCase, Catalog}

  @type slot_key :: String.t()

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc "Returns remaining copies for a character variation slot."
  def remaining(character_id, variation_id)
      when is_binary(character_id) and is_binary(variation_id) do
    GenServer.call(__MODULE__, {:remaining, slot_key(character_id, variation_id)})
  end

  @doc "Lists `{character_id, variation_id}` slots that still have stock."
  def available_slots do
    GenServer.call(__MODULE__, :available_slots)
  end

  @doc "Returns remaining card pulls for a base character (sum of variation stock)."
  def character_remaining(character_id) when is_binary(character_id) do
    GenServer.call(__MODULE__, {:character_remaining, character_id})
  end

  @doc "Returns remaining card pulls for a base character's sealed case capacity."
  def character_capacity(character_id) when is_binary(character_id) do
    GenServer.call(__MODULE__, {:character_capacity, character_id})
  end

  @doc "Atomically consumes one copy from a variation slot."
  def consume(character_id, variation_id)
      when is_binary(character_id) and is_binary(variation_id) do
    GenServer.call(__MODULE__, {:consume, character_id, variation_id})
  end

  @doc "Returns a consumed copy when generation fails or is cancelled."
  def restore(character_id, variation_id)
      when is_binary(character_id) and is_binary(variation_id) do
    GenServer.call(__MODULE__, {:restore, character_id, variation_id})
  end

  @doc false
  def reset, do: GenServer.call(__MODULE__, :reset, :infinity)

  @impl true
  def init(_opts) do
    {:ok, empty_state()}
  end

  @impl true
  def handle_call({:remaining, key}, _from, state) do
    state = ensure_ready(state)
    {:reply, slot_remaining(state, key), state}
  end

  def handle_call(:available_slots, _from, state) do
    state = ensure_ready(state)
    {:reply, list_available_slots(state), state}
  end

  def handle_call({:character_remaining, character_id}, _from, state) do
    state = ensure_ready(state)
    {:reply, Map.get(state.character_remaining, character_id, 0), state}
  end

  def handle_call({:character_capacity, character_id}, _from, state) do
    state = ensure_ready(state)
    {:reply, Map.get(state.capacities, character_id, 0), state}
  end

  def handle_call({:consume, character_id, variation_id}, _from, state) do
    state = ensure_ready(state)
    key = slot_key(character_id, variation_id)

    case slot_remaining(state, key) do
      count when count > 0 ->
        next_count = count - 1
        slot_cap = slot_capacity(state, key)
        character_remaining = Map.get(state.character_remaining, character_id, 0)

        state =
          state
          |> Map.put(:slots, Map.put(state.slots, key, next_count))
          |> Map.put(:slot_capacities, Map.put(state.slot_capacities, key, slot_cap))
          |> Map.put(
            :character_remaining,
            Map.put(state.character_remaining, character_id, max(character_remaining - 1, 0))
          )
          |> persist()

        {:reply, :ok, state}

      _ ->
        {:reply, {:error, :slot_exhausted}, state}
    end
  end

  def handle_call({:restore, character_id, variation_id}, _from, state) do
    state = ensure_ready(state)
    key = slot_key(character_id, variation_id)
    current = slot_remaining(state, key)
    slot_cap = slot_capacity(state, key)
    character_remaining = Map.get(state.character_remaining, character_id, 0)
    character_capacity = Map.get(state.capacities, character_id, 0)

    state =
      state
      |> Map.put(:slots, Map.put(state.slots, key, min(current + 1, slot_cap)))
      |> Map.put(:slot_capacities, Map.put(state.slot_capacities, key, slot_cap))
      |> Map.put(
        :character_remaining,
        Map.put(state.character_remaining, character_id, min(character_remaining + 1, character_capacity))
      )
      |> persist()

    {:reply, :ok, state}
  end

  def handle_call(:reset, _from, _state) do
    File.rm(persistence_path())
    {:reply, :ok, load_or_seed(empty_state()) |> Map.put(:ready, true)}
  end

  defp empty_state do
    %{
      slots: %{},
      capacities: %{},
      slot_capacities: %{},
      character_remaining: %{},
      collection_characters: %{},
      category_slot_copies: %{},
      ready: false
    }
  end

  defp ensure_ready(%{ready: true} = state), do: state

  defp ensure_ready(_state) do
    load_or_seed(empty_state()) |> Map.put(:ready, true)
  end

  defp copies_for_variation(variation, variation_count, case_config) do
    copies =
      if even_print_run_in_tests?() do
        BoosterCase.default_copies_per_variation(variation_count, case_config)
      else
        BoosterCase.copies_per_variation(variation, variation_count, case_config)
      end

    max(copies, 1)
  end

  defp even_print_run_in_tests? do
    Application.get_env(:avatar_backend, :gacha_booster_case) != nil
  end

  defp load_or_seed(state) do
    case load_persisted() do
      {:ok, data} -> Map.merge(state, Map.put(data, :ready, true))
      :missing -> seed_from_catalog(state) |> persist() |> Map.put(:ready, true)
    end
  end

  defp seed_from_catalog(state) do
    case_config = BoosterCase.configured()

    state
    |> seed_collection_from_blueprint(case_config)
    |> seed_legacy_characters(case_config)
  end

  defp seed_collection_from_blueprint(state, case_config) do
    categories_dir = Path.join(Catalog.gacha_dir(), "categories")

    with {:ok, blueprint} <- Blueprint.load("collection-standard") do
      categories_dir
      |> Path.join("*.json")
      |> Path.wildcard()
      |> Enum.reduce(state, fn path, acc ->
        case File.read(path) do
          {:ok, body} ->
            case Jason.decode(body) do
              {:ok, %{"id" => category_id, "characterIds" => character_ids}}
              when is_list(character_ids) and character_ids != [] ->
                slot_copies = Blueprint.slot_copies(blueprint, category_id)
                variation_count = map_size(slot_copies)
                even_copies = BoosterCase.default_copies_per_variation(variation_count, case_config)
                character_capacity = Blueprint.character_capacity(blueprint, category_id)
                category_templates = build_category_slot_copies(slot_copies, even_copies)

                Enum.reduce(character_ids, acc, fn character_id, inner ->
                  %{
                    inner
                    | collection_characters:
                        Map.put(inner.collection_characters, character_id, category_id),
                      category_slot_copies:
                        Map.put_new(inner.category_slot_copies, category_id, category_templates),
                      capacities: Map.put(inner.capacities, character_id, character_capacity),
                      character_remaining:
                        Map.put(inner.character_remaining, character_id, character_capacity)
                  }
                end)

              _ ->
                acc
            end

          _ ->
            acc
        end
      end)
    else
      _ -> state
    end
  end

  defp build_category_slot_copies(slot_copies, even_copies) do
    Enum.into(slot_copies, %{}, fn {variation_id, blueprint_copies} ->
      copies =
        if even_print_run_in_tests?() do
          even_copies
        else
          blueprint_copies
        end

      {variation_id, max(copies, 1)}
    end)
  end

  defp seed_legacy_characters(state, case_config) do
    with {:ok, %{variations: index_variations}} <- Catalog.index_variation_defaults(),
         {:ok, legacy_entries} <- legacy_index_entries() do
      Enum.reduce(legacy_entries, state, fn entry, acc ->
        character = %{
          id: entry["id"],
          variations: index_variations
        }

        seed_character_variations(acc, character, case_config)
      end)
    else
      _ -> state
    end
  end

  defp legacy_index_entries do
    path = Path.join(Catalog.gacha_dir(), "character-index.json")

    case File.read(path) do
      {:ok, body} ->
        case Jason.decode(body) do
          {:ok, %{"characters" => entries}} when is_list(entries) ->
            {:ok, Enum.filter(entries, &(Map.get(&1, "collection") != true))}

          _ ->
            {:error, :invalid_character_index}
        end

      {:error, reason} ->
        {:error, reason}
    end
  end

  defp seed_character_variations(acc, character, case_config) do
    variation_count = length(character.variations)

    {slots, slot_capacities, character_capacity} =
      Enum.reduce(character.variations, {%{}, %{}, 0}, fn variation, {slot_acc, cap_acc, total} ->
        copies = copies_for_variation(variation, variation_count, case_config)
        key = slot_key(character.id, variation.id)

        {
          Map.put(slot_acc, key, copies),
          Map.put(cap_acc, key, copies),
          total + copies
        }
      end)

    %{
      acc
      | slots: Map.merge(acc.slots, slots),
        slot_capacities: Map.merge(acc.slot_capacities, slot_capacities),
        capacities: Map.put(acc.capacities, character.id, character_capacity),
        character_remaining: Map.put(acc.character_remaining, character.id, character_capacity)
    }
  end

  defp slot_remaining(state, key) do
    case Map.get(state.slots, key) do
      count when is_integer(count) -> count
      _ -> default_slot_copies(state, key)
    end
  end

  defp slot_capacity(state, key) do
    case Map.get(state.slot_capacities, key) do
      cap when is_integer(cap) and cap > 0 -> cap
      _ -> default_slot_copies(state, key)
    end
  end

  defp default_slot_copies(state, key) do
    {character_id, variation_id} = parse_slot_key(key)

    with category_id when is_binary(category_id) <- Map.get(state.collection_characters, character_id),
         templates when is_map(templates) <- Map.get(state.category_slot_copies, category_id) do
      Map.get(templates, variation_id, 0)
    else
      _ -> Map.get(state.slot_capacities, key, 0)
    end
  end

  defp list_available_slots(state) do
    legacy_available =
      state.slots
      |> Enum.filter(fn {key, count} ->
        count > 0 and not Map.has_key?(state.collection_characters, elem(parse_slot_key(key), 0))
      end)
      |> Enum.map(fn {key, _count} -> parse_slot_key(key) end)

    collection_available =
      for {character_id, remaining} <- state.character_remaining,
          remaining > 0,
          category_id <- [Map.get(state.collection_characters, character_id)],
          is_binary(category_id),
          variation_id <- Map.keys(Map.get(state.category_slot_copies, category_id, %{})),
          slot_remaining(state, slot_key(character_id, variation_id)) > 0 do
        {character_id, variation_id}
      end

    legacy_available ++ collection_available
  end

  defp slot_key(character_id, variation_id),
    do: Catalog.template_id(character_id, variation_id)

  defp parse_slot_key(key) do
    case String.split(key, "::", parts: 2) do
      [character_id, variation_id] -> {character_id, variation_id}
      _ -> {key, ""}
    end
  end

  defp persistence_path do
    Application.get_env(:avatar_backend, :gacha_stock_path) ||
      Path.join(gacha_data_dir(), "stock.json")
  end

  defp gacha_data_dir do
    Application.get_env(:avatar_backend, :gacha_data_dir) ||
      Path.expand("tmp/gacha", Application.app_dir(:avatar_backend, ".."))
  end

  defp persist(state) do
    if Application.get_env(:avatar_backend, :gacha_skip_stock_persist, false) do
      state
    else
      do_persist(state)
    end
  end

  defp do_persist(%{slots: slots, capacities: capacities, character_remaining: character_remaining} = state) do
    path = persistence_path()
    File.mkdir_p!(Path.dirname(path))

    payload = %{
      "slots" => slots,
      "capacities" => capacities,
      "characterRemaining" => character_remaining
    }

    File.write!(path, Jason.encode!(payload, pretty: true))
    state
  end

  defp load_persisted do
    path = persistence_path()

    if File.exists?(path) do
      case File.read(path) do
        {:ok, body} ->
          case Jason.decode(body) do
            {:ok, %{"slots" => slots, "capacities" => capacities} = json} ->
              slots = string_key_map(slots)
              capacities = string_key_map(capacities)

              character_remaining =
                case Map.get(json, "characterRemaining") do
                  map when is_map(map) -> string_key_map(map)
                  _ -> recompute_character_remaining(slots)
                end

              {:ok,
               %{
                 slots: slots,
                 capacities: capacities,
                 slot_capacities: slots,
                 character_remaining: character_remaining,
                 collection_characters: %{},
                 category_slot_copies: %{}
               }}

            _ ->
              :missing
          end

        _ ->
          :missing
      end
    else
      :missing
    end
  end

  defp recompute_character_remaining(slots) do
    slots
    |> Enum.group_by(fn {key, _count} ->
      case String.split(key, "::", parts: 2) do
        [character_id, _variation_id] -> character_id
        _ -> key
      end
    end)
    |> Map.new(fn {character_id, entries} ->
      {character_id, Enum.reduce(entries, 0, fn {_key, count}, acc -> acc + count end)}
    end)
  end

  defp string_key_map(map) when is_map(map) do
    Map.new(map, fn {k, v} -> {to_string(k), v} end)
  end
end
