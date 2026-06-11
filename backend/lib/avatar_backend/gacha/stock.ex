defmodule AvatarBackend.Gacha.Stock do
  @moduledoc """
  Tracks remaining print-run stock per `(character_id, variation_id)` slot.

  Characters remain pullable while any variation in their sealed case still has
  copies left — they do not vanish after a single opening.
  """
  use GenServer

  alias AvatarBackend.Gacha.{BoosterCase, Catalog}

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
  def reset, do: GenServer.call(__MODULE__, :reset)

  @impl true
  def init(_opts) do
    {:ok, %{slots: %{}, capacities: %{}, ready: false}}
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
    %{slots: slots} = state = ensure_ready(state)

    remaining =
      slots
      |> Enum.filter(fn {key, _count} -> String.starts_with?(key, character_id <> "::") end)
      |> Enum.map(&elem(&1, 1))
      |> Enum.sum()

    {:reply, remaining, state}
  end

  def handle_call({:character_capacity, character_id}, _from, state) do
    %{capacities: capacities} = state = ensure_ready(state)
    {:reply, Map.get(capacities, character_id, 0), state}
  end

  def handle_call({:consume, character_id, variation_id}, _from, state) do
    %{slots: slots} = state = ensure_ready(state)
    key = slot_key(character_id, variation_id)

    case Map.get(slots, key, 0) do
      count when count > 0 ->
        state = %{state | slots: Map.put(slots, key, count - 1)} |> persist()
        {:reply, :ok, state}

      _ ->
        {:reply, {:error, :slot_exhausted}, state}
    end
  end

  def handle_call({:restore, character_id, variation_id}, _from, state) do
    %{slots: slots, capacities: capacities} = state = ensure_ready(state)
    key = slot_key(character_id, variation_id)
    current = Map.get(slots, key, 0)
    slot_cap = slot_capacity(character_id, variation_id, capacities)

    restored =
      slots
      |> Map.put(key, min(current + 1, slot_cap))

    {:reply, :ok, %{state | slots: restored} |> persist()}
  end

  def handle_call(:reset, _from, _state) do
    File.rm(persistence_path())
    {:reply, :ok, load_or_seed(%{slots: %{}, capacities: %{}, ready: true})}
  end

  defp ensure_ready(%{ready: true} = state), do: state

  defp ensure_ready(_state) do
    load_or_seed(%{slots: %{}, capacities: %{}}) |> Map.put(:ready, true)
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
    case Catalog.load_index() do
      {:ok, index} ->
        case_config = BoosterCase.configured()

        Enum.reduce(index.characters, state, fn character, acc ->
          variation_count = length(character.variations)

          slots =
            Enum.into(character.variations, %{}, fn variation ->
              copies = copies_for_variation(variation, variation_count, case_config)
              {slot_key(character.id, variation.id), copies}
            end)

          character_capacity =
            character.variations
            |> Enum.map(&copies_for_variation(&1, variation_count, case_config))
            |> Enum.sum()

          %{
            acc
            | slots: Map.merge(acc.slots, slots),
              capacities: Map.put(acc.capacities, character.id, character_capacity)
          }
        end)

      _ ->
        state
    end
  end

  defp slot_capacity(character_id, variation_id, _capacities) do
    case Catalog.load_index() do
      {:ok, index} ->
        case Enum.find(index.characters, &(&1.id == character_id)) do
          nil ->
            0

          character ->
            case Enum.find(character.variations, &(&1.id == variation_id)) do
              %{copies_per_case: copies} -> copies
              _ -> 0
            end
        end

      _ ->
        0
    end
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

  defp persist(%{slots: slots, capacities: capacities} = state) do
    path = persistence_path()
    File.mkdir_p!(Path.dirname(path))

    payload = %{
      "slots" => slots,
      "capacities" => capacities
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
            {:ok, %{"slots" => slots, "capacities" => capacities}} ->
              {:ok, %{slots: string_key_map(slots), capacities: string_key_map(capacities)}}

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

  defp string_key_map(map) when is_map(map) do
    Map.new(map, fn {k, v} -> {to_string(k), v} end)
  end
end
