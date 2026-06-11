defmodule AvatarBackend.Marketplace.SavedListings do
  @moduledoc """
  Per-user saved marketplace listings (watch without bidding).

  Mirrors familiar "save for later" patterns from auction apps — bookmark active
  listings and review them from My activity.
  """
  use GenServer

  @call_timeout 5_000

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc "Returns saved listing keys for a user as `%{character_id, auction_id}` maps."
  def list(uid) when is_binary(uid), do: GenServer.call(__MODULE__, {:list, uid}, @call_timeout)
  def list(_), do: []

  @doc "Whether the user saved a specific listing."
  def saved?(uid, character_id, auction_id)
      when is_binary(uid) and is_binary(character_id) and is_binary(auction_id) do
    GenServer.call(__MODULE__, {:saved?, uid, character_id, auction_id}, @call_timeout)
  end

  def saved?(_, _, _), do: false

  @doc "Adds or removes a listing from the user's saved list."
  def toggle(uid, character_id, auction_id)
      when is_binary(uid) and is_binary(character_id) and is_binary(auction_id) do
    GenServer.call(__MODULE__, {:toggle, uid, character_id, auction_id}, @call_timeout)
  end

  @doc "Clears persisted saved lists (tests)."
  def reset do
    GenServer.call(__MODULE__, :reset, @call_timeout)
  end

  @impl true
  def init(_opts) do
    {:ok, load_persisted(%{by_user: %{}})}
  end

  @impl true
  def handle_call({:list, uid}, _from, state) do
    {:reply, Map.get(state.by_user, uid, []), state}
  end

  @impl true
  def handle_call({:saved?, uid, character_id, auction_id}, _from, state) do
    key = listing_key(character_id, auction_id)
    saved = key in Map.get(state.by_user, uid, [])
    {:reply, saved, state}
  end

  @impl true
  def handle_call({:toggle, uid, character_id, auction_id}, _from, state) do
    key = listing_key(character_id, auction_id)
    current = Map.get(state.by_user, uid, [])

    {next, saved?} =
      if key in current do
        {List.delete(current, key), false}
      else
        {[key | current] |> Enum.uniq(), true}
      end

    state = %{state | by_user: Map.put(state.by_user, uid, next)} |> persist()
    {:reply, {:ok, saved?}, state}
  end

  @impl true
  def handle_call(:reset, _from, _state) do
    File.rm(persistence_path())
    {:reply, :ok, %{by_user: %{}}}
  end

  defp listing_key(character_id, auction_id), do: "#{character_id}:#{auction_id}"

  defp persistence_path do
    Application.get_env(:avatar_backend, :marketplace_saved_listings_path) ||
      Path.join(data_dir(), "saved_listings.json")
  end

  defp data_dir do
    Application.get_env(:avatar_backend, :gacha_data_dir) ||
      Path.expand("tmp/gacha", Application.app_dir(:avatar_backend, ".."))
  end

  defp persist(state) do
    path = persistence_path()
    File.mkdir_p!(Path.dirname(path))

    File.write!(
      path,
      Jason.encode!(%{"users" => state.by_user}, pretty: true)
    )

    state
  end

  defp load_persisted(state) do
    path = persistence_path()

    if File.exists?(path) do
      case File.read(path) do
        {:ok, body} ->
          case Jason.decode(body) do
            {:ok, %{"users" => users}} when is_map(users) ->
              %{state | by_user: users}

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
end
