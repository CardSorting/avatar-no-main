defmodule AvatarBackend.Gacha.Registry do
  @moduledoc """
  Owned avatar instance ledger.

  Each pull mints a unique instance from a character's sealed booster-case stock.
  Multiple users can own the same character look; characters stay in the pool until
  their case print run is exhausted.
  """
  use GenServer

  alias AvatarBackend.Gacha.{Catalog, Stock}

  @type entry :: %{
          collectible_id: String.t(),
          character_id: String.t(),
          variation_id: String.t(),
          owner_uid: String.t(),
          batch_id: String.t() | nil,
          status: :pending | :collected,
          display_name: String.t() | nil,
          character_name: String.t() | nil,
          variation_name: String.t() | nil,
          image_url: String.t() | nil,
          claimed_at: DateTime.t(),
          collected_at: DateTime.t() | nil
        }

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc "Consumes case stock and mints a unique owned instance for `uid`."
  def claim_instance(character_id, variation_id, uid, metadata)
      when is_binary(character_id) and is_binary(variation_id) and is_binary(uid) do
    GenServer.call(__MODULE__, {:claim_instance, character_id, variation_id, uid, metadata})
  end

  @doc "Backward-compatible claim helper used in tests and seeds."
  def claim(collectible_id, uid, metadata)
      when is_binary(collectible_id) and is_binary(uid) do
    case Catalog.parse_collectible_id(collectible_id) do
      {:ok, character_id, variation_id} ->
        case claim_instance(character_id, variation_id, uid, metadata) do
          {:ok, _instance_id} -> :ok
          {:error, :sold_out} -> {:error, :already_claimed}
          error -> error
        end

      :error ->
        GenServer.call(__MODULE__, {:claim_legacy_instance, collectible_id, uid, metadata})
    end
  end

  @doc "Associates a created batch id with an existing pending claim."
  def attach_batch(collectible_id, batch_id)
      when is_binary(collectible_id) and is_binary(batch_id) do
    GenServer.call(__MODULE__, {:attach_batch, collectible_id, batch_id})
  end

  @doc "Marks a pending claim as collected after generation succeeds."
  def finalize(batch_id, image_url) when is_binary(batch_id) do
    GenServer.call(__MODULE__, {:finalize, batch_id, image_url})
  end

  @doc "Returns a pending or collected claim to the pool."
  def release(batch_id) when is_binary(batch_id) do
    GenServer.call(__MODULE__, {:release, batch_id})
  end

  @doc "Releases a claim by collectible id when batch creation fails."
  def release_collectible(collectible_id) when is_binary(collectible_id) do
    GenServer.call(__MODULE__, {:release_collectible, collectible_id})
  end

  @doc "Returns all collected items, optionally filtered by owner."
  def list_collected(owner_uid \\ nil) do
    GenServer.call(__MODULE__, {:list_collected, owner_uid})
  end

  @doc "Returns every owned instance for a user (pending generation and collected)."
  def list_inventory(owner_uid) when is_binary(owner_uid) do
    GenServer.call(__MODULE__, {:list_inventory, owner_uid})
  end

  @doc "Returns a set of owned `(character, variation)` template ids for novelty weighting."
  def owned_template_ids(owner_uid) when is_binary(owner_uid) do
    GenServer.call(__MODULE__, {:owned_template_ids, owner_uid})
  end

  def owned_template_ids(_), do: MapSet.new()

  @doc "Returns character ids the user owns at least one variation of."
  def owned_character_ids(owner_uid) when is_binary(owner_uid) do
    GenServer.call(__MODULE__, {:owned_character_ids, owner_uid})
  end

  def owned_character_ids(_), do: MapSet.new()

  @doc "Returns the newest collected items across all owners."
  def list_recent_collected(limit \\ 12) when is_integer(limit) and limit > 0 do
    GenServer.call(__MODULE__, {:list_recent_collected, limit})
  end

  @doc "Returns a collectible entry by id."
  def get_collectible(collectible_id) when is_binary(collectible_id) do
    GenServer.call(__MODULE__, {:get_collectible, collectible_id})
  end

  @doc "Returns a collectible entry by batch id after finalize."
  def get_by_batch(batch_id) when is_binary(batch_id) do
    GenServer.call(__MODULE__, {:get_by_batch, batch_id})
  end

  @doc "Transfers collected ownership from one user to another."
  def transfer_ownership(collectible_id, from_uid, to_uid)
      when is_binary(collectible_id) and is_binary(from_uid) and is_binary(to_uid) do
    GenServer.call(__MODULE__, {:transfer_ownership, collectible_id, from_uid, to_uid})
  end

  @doc false
  def reset, do: GenServer.call(__MODULE__, :reset)

  @impl true
  def init(_opts) do
    state = %{by_collectible: %{}, by_batch: %{}}
    {:ok, load_persisted(state)}
  end

  @impl true
  def handle_call({:claim_instance, character_id, variation_id, uid, metadata}, _from, state) do
    with :ok <- Stock.consume(character_id, variation_id) do
      instance_id = generate_instance_id()
      now = DateTime.utc_now()

      entry = %{
        collectible_id: instance_id,
        character_id: character_id,
        variation_id: variation_id,
        template_id: Catalog.template_id(character_id, variation_id),
        owner_uid: uid,
        batch_id: Map.get(metadata, :batch_id),
        status: :pending,
        display_name: Map.get(metadata, :display_name),
        character_name: Map.get(metadata, :character_name),
        variation_name: Map.get(metadata, :variation_name),
        gacha_tier: Map.get(metadata, :gacha_tier),
        image_url: nil,
        claimed_at: now,
        collected_at: nil
      }

      state =
        state
        |> put_collectible_entry(instance_id, entry)
        |> maybe_put_batch_index(entry)

      {:reply, {:ok, instance_id}, persist(state)}
    else
      {:error, :slot_exhausted} -> {:reply, {:error, :sold_out}, state}
      error -> {:reply, error, state}
    end
  end

  def handle_call({:claim_legacy_instance, collectible_id, uid, metadata}, _from, state) do
    cond do
      Map.has_key?(state.by_collectible, collectible_id) ->
        {:reply, {:error, :already_claimed}, state}

      true ->
        with {:ok, character_id, variation_id} <- Catalog.parse_collectible_id(collectible_id),
             :ok <- Stock.consume(character_id, variation_id) do
          now = DateTime.utc_now()

          entry = %{
            collectible_id: collectible_id,
            character_id: character_id,
            variation_id: variation_id,
            template_id: Catalog.template_id(character_id, variation_id),
            owner_uid: uid,
            batch_id: Map.get(metadata, :batch_id),
            status: :pending,
            display_name: Map.get(metadata, :display_name),
            character_name: Map.get(metadata, :character_name),
            variation_name: Map.get(metadata, :variation_name),
            image_url: nil,
            claimed_at: now,
            collected_at: nil
          }

          state =
            state
            |> put_collectible_entry(collectible_id, entry)
            |> maybe_put_batch_index(entry)

          {:reply, :ok, persist(state)}
        else
          {:error, :slot_exhausted} -> {:reply, {:error, :sold_out}, state}
          :error -> {:reply, {:error, :invalid_collectible}, state}
        end
    end
  end

  def handle_call({:attach_batch, collectible_id, batch_id}, _from, state) do
    case Map.fetch(state.by_collectible, collectible_id) do
      {:ok, entry} ->
        entry = %{entry | batch_id: batch_id}

        state =
          state
          |> put_collectible_entry(collectible_id, entry)
          |> put_batch_entry(batch_id, collectible_id)
          |> persist()

        {:reply, :ok, state}

      :error ->
        {:reply, {:error, :not_found}, state}
    end
  end

  def handle_call({:finalize, batch_id, image_url}, _from, state) do
    case Map.fetch(state.by_batch, batch_id) do
      {:ok, collectible_id} ->
        entry =
          state.by_collectible
          |> Map.fetch!(collectible_id)
          |> Map.merge(%{status: :collected, image_url: image_url, collected_at: DateTime.utc_now()})

        {:reply, :ok, state |> put_collectible_entry(collectible_id, entry) |> persist()}

      :error ->
        {:reply, :ignored, state}
    end
  end

  def handle_call({:release_collectible, collectible_id}, _from, state) do
    case Map.fetch(state.by_collectible, collectible_id) do
      {:ok, %{batch_id: batch_id} = entry} ->
        :ok = Stock.restore(entry.character_id, entry.variation_id)

        state =
          state
          |> Map.update!(:by_collectible, &Map.delete(&1, collectible_id))
          |> maybe_delete_batch(batch_id)
          |> persist()

        {:reply, :ok, state}

      :error ->
        {:reply, :ignored, state}
    end
  end

  def handle_call({:release, batch_id}, _from, state) do
    case Map.fetch(state.by_batch, batch_id) do
      {:ok, collectible_id} ->
        entry = Map.fetch!(state.by_collectible, collectible_id)
        :ok = Stock.restore(entry.character_id, entry.variation_id)

        state =
          state
          |> Map.update!(:by_collectible, &Map.delete(&1, collectible_id))
          |> Map.update!(:by_batch, &Map.delete(&1, batch_id))
          |> persist()

        {:reply, :ok, state}

      :error ->
        {:reply, :ignored, state}
    end
  end

  def handle_call({:get_collectible, collectible_id}, _from, state) do
    {:reply, Map.get(state.by_collectible, collectible_id), state}
  end

  def handle_call({:get_by_batch, batch_id}, _from, state) do
    reply =
      case Map.fetch(state.by_batch, batch_id) do
        {:ok, collectible_id} -> Map.get(state.by_collectible, collectible_id)
        :error -> nil
      end

    {:reply, reply, state}
  end

  def handle_call({:transfer_ownership, collectible_id, from_uid, to_uid}, _from, state) do
    case Map.fetch(state.by_collectible, collectible_id) do
      {:ok, %{owner_uid: ^from_uid, status: :collected} = entry} ->
        entry = %{entry | owner_uid: to_uid}
        {:reply, :ok, state |> put_collectible_entry(collectible_id, entry) |> persist()}

      {:ok, %{owner_uid: ^from_uid}} ->
        {:reply, {:error, :collectible_not_collected}, state}

      {:ok, %{owner_uid: _}} ->
        {:reply, {:error, :not_owner}, state}

      :error ->
        {:reply, {:error, :not_found}, state}
    end
  end

  def handle_call({:list_collected, owner_uid}, _from, state) do
    entries =
      state.by_collectible
      |> Map.values()
      |> Enum.filter(&(&1.status == :collected))
      |> Enum.filter(fn entry ->
        is_nil(owner_uid) or entry.owner_uid == owner_uid
      end)
      |> Enum.sort_by(& &1.collected_at, DateTime)

    {:reply, entries, state}
  end

  def handle_call({:list_inventory, owner_uid}, _from, state) do
    entries =
      state.by_collectible
      |> Map.values()
      |> Enum.filter(&(&1.owner_uid == owner_uid))
      |> Enum.sort_by(
        fn entry ->
          entry.collected_at || entry.claimed_at || ~U[1970-01-01 00:00:00Z]
        end,
        DateTime
      )

    {:reply, entries, state}
  end

  def handle_call({:owned_template_ids, owner_uid}, _from, state) do
    {:reply, template_ids_for_user(state, owner_uid), state}
  end

  def handle_call({:owned_character_ids, owner_uid}, _from, state) do
    ids =
      state.by_collectible
      |> Map.values()
      |> Enum.filter(&(&1.owner_uid == owner_uid))
      |> Enum.map(&Map.get(&1, :character_id))
      |> Enum.reject(&is_nil/1)
      |> MapSet.new()

    {:reply, ids, state}
  end

  defp template_ids_for_user(state, owner_uid) do
    state.by_collectible
    |> Map.values()
    |> Enum.filter(&(&1.owner_uid == owner_uid))
    |> Enum.map(&Map.get(&1, :template_id))
    |> Enum.reject(&is_nil/1)
    |> MapSet.new()
  end

  def handle_call({:list_recent_collected, limit}, _from, state) do
    entries =
      state.by_collectible
      |> Map.values()
      |> Enum.filter(&(&1.status == :collected))
      |> Enum.sort_by(& &1.collected_at, {:desc, DateTime})
      |> Enum.take(limit)

    {:reply, entries, state}
  end

  def handle_call(:reset, _from, _state) do
    File.rm(persistence_path())
    {:reply, :ok, %{by_collectible: %{}, by_batch: %{}}}
  end

  defp generate_instance_id do
    "inst_" <> Base.encode16(:crypto.strong_rand_bytes(8), case: :lower)
  end

  defp put_collectible_entry(state, collectible_id, entry) do
    %{state | by_collectible: Map.put(state.by_collectible, collectible_id, entry)}
  end

  defp put_batch_entry(state, nil, _collectible_id), do: state

  defp put_batch_entry(state, batch_id, collectible_id) do
    %{state | by_batch: Map.put(state.by_batch, batch_id, collectible_id)}
  end

  defp maybe_put_batch_index(state, %{batch_id: batch_id} = entry) when is_binary(batch_id) do
    put_batch_entry(state, batch_id, entry.collectible_id)
  end

  defp maybe_put_batch_index(state, _entry), do: state

  defp maybe_delete_batch(state, batch_id) when is_binary(batch_id) do
    Map.update!(state, :by_batch, &Map.delete(&1, batch_id))
  end

  defp maybe_delete_batch(state, _), do: state

  defp persistence_path do
    Application.get_env(:avatar_backend, :gacha_registry_path) ||
      Path.join(gacha_data_dir(), "registry.json")
  end

  defp gacha_data_dir do
    Application.get_env(:avatar_backend, :gacha_data_dir) ||
      Path.expand("tmp/gacha", Application.app_dir(:avatar_backend, ".."))
  end

  defp persist(state) do
    path = persistence_path()
    File.mkdir_p!(Path.dirname(path))

    payload =
      state.by_collectible
      |> Map.values()
      |> Enum.map(&serialize_entry/1)

    File.write!(path, Jason.encode!(%{"entries" => payload}, pretty: true))
    state
  end

  defp load_persisted(state) do
    path = persistence_path()

    if File.exists?(path) do
      case File.read(path) do
        {:ok, body} ->
          case Jason.decode(body) do
            {:ok, %{"entries" => entries}} when is_list(entries) ->
              Enum.reduce(entries, state, fn entry, acc ->
                deserialized = deserialize_entry(entry)

                acc
                |> put_collectible_entry(deserialized.collectible_id, deserialized)
                |> maybe_put_batch_index(deserialized)
              end)

            _ ->
              state
          end

        _ ->
          state
      end
    else
      state
    end
  end

  defp serialize_entry(entry) do
    %{
      "collectibleId" => entry.collectible_id,
      "templateId" => Map.get(entry, :template_id),
      "characterId" => entry.character_id,
      "variationId" => entry.variation_id,
      "ownerUid" => entry.owner_uid,
      "batchId" => entry.batch_id,
      "status" => Atom.to_string(entry.status),
      "displayName" => entry.display_name,
      "characterName" => entry.character_name,
      "variationName" => entry.variation_name,
      "imageUrl" => entry.image_url,
      "claimedAt" => datetime_to_iso(entry.claimed_at),
      "collectedAt" => datetime_to_iso(entry.collected_at)
    }
  end

  defp deserialize_entry(entry) do
    collectible_id =
      entry["collectibleId"] ||
        Catalog.template_id(entry["characterId"], entry["variationId"])

    %{
      collectible_id: collectible_id,
      character_id: entry["characterId"],
      variation_id: entry["variationId"],
      template_id:
        entry["templateId"] ||
          Catalog.template_id(entry["characterId"], entry["variationId"]),
      owner_uid: entry["ownerUid"],
      batch_id: entry["batchId"],
      status: entry_status(entry["status"]),
      display_name: entry["displayName"],
      character_name: entry["characterName"],
      variation_name: entry["variationName"] || entry["recipeName"],
      image_url: entry["imageUrl"],
      claimed_at: parse_datetime(entry["claimedAt"]),
      collected_at: parse_datetime(entry["collectedAt"])
    }
  end

  defp datetime_to_iso(%DateTime{} = dt), do: DateTime.to_iso8601(dt)
  defp datetime_to_iso(_), do: nil

  defp entry_status("collected"), do: :collected
  defp entry_status("pending"), do: :pending
  defp entry_status(_), do: :pending

  defp parse_datetime(nil), do: nil

  defp parse_datetime(value) when is_binary(value) do
    case DateTime.from_iso8601(value) do
      {:ok, dt, _} -> dt
      _ -> nil
    end
  end
end
