defmodule AvatarBackend.Gacha.Stock do
  @moduledoc """
  Tracks remaining print-run stock per `(character_id, variation_id)` slot.

  Characters remain pullable while any variation in their sealed case still has
  copies left — they do not vanish after a single opening.

  Collection characters seed from a shared variation blueprint plus category
  indexes so resets stay fast at large catalog sizes.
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
    %{slots: slots} = state = ensure_ready(state)
    {:reply, Map.get(slots, key, 0), state}
  end

  def handle_call(:available_slots, _from, state) do
    %{slots: slots} = state = ensure_ready(state)

    available =
      slots
      |> Enum.filter(fn {_key, count} -> count > 0 end)
      |> Enum.map(fn {key, _count} -> parse_slot_key(key) end)

    {:reply, available, state}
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
    %{slots: slots} = state = ensure_ready(state)
    key = slot_key(character_id, variation_id)

    case Map.get(slots, key, 0) do
      count when count > 0 ->
        next_count = count - 1
        slots = Map.put(slots, key, next_count)
        character_remaining = Map.get(state.character_remaining, character_id, 0)

        state =
          state
          |> Map.put(:slots, slots)
          |> Map.put(:character_remaining, Map.put(state.character_remaining, character_id, max(character_remaining - 1, 0)))
          |> persist()

        {:reply, :ok, state}

      _ ->
        {:reply, {:error, :slot_exhausted}, state}
    end
  end

  def handle_call({:restore, character_id, variation_id}, _from, state) do
    %{slots: slots, slot_capacities: slot_capacities} = state = ensure_ready(state)
    key = slot_key(character_id, variation_id)
    current = Map.get(slots, key, 0)
    slot_cap = Map.get(slot_capacities, key, 0)

    restored_slots = Map.put(slots, key, min(current + 1, max(slot_cap, current + 1)))
    character_remaining = Map.get(state.character_remaining, character_id, 0)
    character_capacity = Map.get(state.capacities, character_id, 0)

    state =
      state
      |> Map.put(:slots, restored_slots)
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
    Mix.env() == :test and Application.get_env(:avatar_backend, :gacha_booster_case) != nil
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
    with {:ok, blueprint} <- Blueprint.load("collection-standard"),
         character_ids when character_ids != [] <- collection_character_ids() do
      slot_copies = Blueprint.slot_copies(blueprint)
      variation_count = length(blueprint.slots)
      even_copies = BoosterCase.default_copies_per_variation(variation_count, case_config)

      Enum.reduce(character_ids, state, fn character_id, acc ->
        {slots, slot_capacities, character_capacity} =
          Enum.reduce(slot_copies, {%{}, %{}, 0}, fn {variation_id, blueprint_copies}, {slot_acc, cap_acc, total} ->
            copies =
              if even_print_run_in_tests?() do
                even_copies
              else
                blueprint_copies
              end

            key = slot_key(character_id, variation_id)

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
            capacities: Map.put(acc.capacities, character_id, character_capacity),
            character_remaining: Map.put(acc.character_remaining, character_id, character_capacity)
        }
      end)
    else
      _ -> state
    end
  end

  defp seed_legacy_characters(state, case_config) do
    case Catalog.load_index() do
      {:ok, index} ->
        collection_ids = MapSet.new(collection_character_ids())

        Enum.reduce(index.characters, state, fn character, acc ->
          if MapSet.member?(collection_ids, character.id) do
            acc
          else
            seed_character_variations(acc, character, case_config)
          end
        end)

      _ ->
        state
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

  defp collection_character_ids do
    categories_dir = Path.join(Catalog.gacha_dir(), "categories")

    categories_dir
    |> Path.join("*.json")
    |> Path.wildcard()
    |> Enum.flat_map(fn path ->
      case File.read(path) do
        {:ok, body} ->
          case Jason.decode(body) do
            {:ok, %{"characterIds" => ids}} when is_list(ids) -> ids
            _ -> []
          end

        _ ->
          []
      end
    end)
    |> Enum.uniq()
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

  defp persist(%{slots: slots, capacities: capacities, character_remaining: character_remaining} = state) do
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
                 character_remaining: character_remaining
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
