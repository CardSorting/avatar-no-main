defmodule AvatarBackend.Gacha.Registry do
  @moduledoc """
  Global collectible ownership ledger. Each `(character, variation)` pair can be
  claimed by at most one user.
  """
  use GenServer

  alias AvatarBackend.Gacha.Catalog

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

  @doc "Collectible ids that are not pending or collected."
  def available_collectible_ids do
    GenServer.call(__MODULE__, :available_collectible_ids)
  end

  @doc "Atomically reserves a collectible for `uid` before batch creation."
  def claim(collectible_id, uid, metadata)
      when is_binary(collectible_id) and is_binary(uid) do
    GenServer.call(__MODULE__, {:claim, collectible_id, uid, metadata})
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

  @doc "Returns collectible ids that are unavailable."
  def claimed_collectible_ids do
    GenServer.call(__MODULE__, :claimed_collectible_ids)
  end

  @doc false
  def reset, do: GenServer.call(__MODULE__, :reset)

  @impl true
  def init(_opts) do
    state = %{by_collectible: %{}, by_batch: %{}}
    {:ok, load_persisted(state)}
  end

  @impl true
  def handle_call(:available_collectible_ids, _from, state) do
    with {:ok, collectibles} <- Catalog.list_collectibles() do
      claimed = Map.keys(state.by_collectible) |> MapSet.new()

      available =
        collectibles
        |> Enum.map(& &1.collectible_id)
        |> Enum.reject(&MapSet.member?(claimed, &1))

      {:reply, available, state}
    else
      _ -> {:reply, [], state}
    end
  end

  def handle_call(:claimed_collectible_ids, _from, state) do
    {:reply, Map.keys(state.by_collectible) |> MapSet.new(), state}
  end

  def handle_call({:claim, collectible_id, uid, metadata}, _from, state) do
    cond do
      Map.has_key?(state.by_collectible, collectible_id) ->
        {:reply, {:error, :already_claimed}, state}

      true ->
        with {:ok, character_id, variation_id} <- Catalog.parse_collectible_id(collectible_id) do
          now = DateTime.utc_now()

          entry = %{
            collectible_id: collectible_id,
            character_id: character_id,
            variation_id: variation_id,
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
      {:ok, %{batch_id: batch_id}} ->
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

  def handle_call(:reset, _from, _state) do
    File.rm(persistence_path())
    {:reply, :ok, %{by_collectible: %{}, by_batch: %{}}}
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
        Catalog.collectible_id(entry["characterId"], entry["variationId"])

    %{
      collectible_id: collectible_id,
      character_id: entry["characterId"],
      variation_id: entry["variationId"],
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
