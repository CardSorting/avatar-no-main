defmodule AvatarBackend.Gacha.Watchlist do
  @moduledoc """
  Per-user character watchlists for featured-banner alerts.

  Mirrors familiar "notify me when this banner returns" patterns from gacha games.
  """
  use GenServer

  alias AvatarBackend.Gacha.{Catalog, Rotation}

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc "Returns character ids the user is watching."
  def list(uid) when is_binary(uid), do: GenServer.call(__MODULE__, {:list, uid})
  def list(_), do: []

  @doc "Whether the user watches a character collection."
  def watched?(uid, character_id) when is_binary(uid) and is_binary(character_id) do
    GenServer.call(__MODULE__, {:watched?, uid, character_id})
  end

  def watched?(_, _), do: false

  @doc "Adds or removes a character from the user's watchlist."
  def toggle(uid, character_id) when is_binary(uid) and is_binary(character_id) do
    GenServer.call(__MODULE__, {:toggle, uid, character_id})
  end

  @doc "Enriched watchlist entries with current rotation status labels."
  def entries_for(uid) when is_binary(uid) do
    with {:ok, banner} <- Rotation.current_banner(),
         {:ok, index} <- Catalog.load_index() do
      character_map = Map.new(index.characters, &{&1.id, &1})
      status_map = rotation_status_map(banner)

      uid
      |> list()
      |> Enum.flat_map(fn character_id ->
        case Map.get(character_map, character_id) do
          nil ->
            []

          meta ->
            status = Map.get(status_map, character_id, default_status())

            [
              %{
                id: character_id,
                name: meta.name,
                category: meta.category,
                image_url: Catalog.portrait_url(meta),
                rotation_status: status.status,
                rotation_label: status.label,
                featured_now: status.status == "live",
                upcoming: status.status == "upcoming"
              }
            ]
        end
      end)
    else
      _ -> []
    end
  end

  @doc "Unread watchlist notifications for the current banner cycle."
  def pending_notifications(uid, banner) when is_binary(uid) and is_map(banner) do
    GenServer.call(__MODULE__, {:pending_notifications, uid, banner})
  end

  def pending_notifications(_, _), do: []

  @doc "Characters on the watchlist that are on the featured banner."
  def featured_alerts(uid, banner) when is_binary(uid) and is_map(banner) do
    active = MapSet.new(banner.active_character_ids)

    uid
    |> list()
    |> Enum.filter(&MapSet.member?(active, &1))
    |> Enum.map(fn character_id ->
      character = Enum.find(banner.characters, &(&1.id == character_id))

      %{
        character_id: character_id,
        name: character && character.name,
        message: "#{character_name(character)} is live on the featured banner"
      }
    end)
  end

  def featured_alerts(_, _), do: []

  @doc "Marks the current banner cycle as seen for notification purposes."
  def acknowledge_banner(uid, cycle_index)
      when is_binary(uid) and is_integer(cycle_index) do
    GenServer.call(__MODULE__, {:acknowledge_banner, uid, cycle_index})
  end

  @doc "Clears persisted watchlists (tests)."
  def reset do
    GenServer.call(__MODULE__, :reset)
  end

  @impl true
  def init(_opts) do
    {:ok, load_persisted(%{by_user: %{}, last_seen_cycle: %{}})}
  end

  @impl true
  def handle_call({:list, uid}, _from, state) do
    {:reply, Map.get(state.by_user, uid, []), state}
  end

  @impl true
  def handle_call({:watched?, uid, character_id}, _from, state) do
    watched = character_id in Map.get(state.by_user, uid, [])
    {:reply, watched, state}
  end

  @impl true
  def handle_call({:toggle, uid, character_id}, _from, state) do
    current = Map.get(state.by_user, uid, [])

    {next, watched?} =
      if character_id in current do
        {List.delete(current, character_id), false}
      else
        {[character_id | current] |> Enum.uniq(), true}
      end

    state = %{state | by_user: Map.put(state.by_user, uid, next)} |> persist()
    {:reply, {:ok, watched?}, state}
  end

  @impl true
  def handle_call({:acknowledge_banner, uid, cycle_index}, _from, state) do
    state = %{state | last_seen_cycle: Map.put(state.last_seen_cycle, uid, cycle_index)} |> persist()
    {:reply, :ok, state}
  end

  @impl true
  def handle_call({:pending_notifications, uid, banner}, _from, state) do
    last_seen = Map.get(state.last_seen_cycle, uid)

    notifications =
      if last_seen != banner.cycle_index do
        featured_alerts_from_state(state, uid, banner)
      else
        []
      end

    {:reply, notifications, state}
  end

  @impl true
  def handle_call(:reset, _from, _state) do
    File.rm(persistence_path())
    {:reply, :ok, %{by_user: %{}, last_seen_cycle: %{}}}
  end

  defp featured_alerts_from_state(state, uid, banner) do
    active = MapSet.new(banner.active_character_ids)

    state.by_user
    |> Map.get(uid, [])
    |> Enum.filter(&MapSet.member?(active, &1))
    |> Enum.map(fn character_id ->
      character = Enum.find(banner.characters, &(&1.id == character_id))

      %{
        character_id: character_id,
        name: character && character.name,
        message: "#{character_name(character)} is live on the featured banner"
      }
    end)
  end

  defp rotation_status_map(banner) do
    featured =
      Map.new(banner.characters, fn character ->
        {character.id,
         %{
           status: if(character.exhausted, do: "sold_out", else: "live"),
           label: if(character.exhausted, do: "Featured · sold out", else: "Featured · live now")
         }}
      end)

    upcoming =
      Map.new(banner.upcoming, fn character ->
        {character.id, %{status: "upcoming", label: "Up next · #{banner.upcoming_starts_label}"}}
      end)

    waiting =
      Map.new(banner.waiting, fn character ->
        {character.id, %{status: "waiting", label: "Later rotation"}}
      end)

    featured |> Map.merge(upcoming) |> Map.merge(waiting)
  end

  defp default_status do
    %{status: "waiting", label: "Later rotation"}
  end

  defp character_name(%{name: name}), do: name
  defp character_name(_), do: "A watched collection"

  defp persistence_path do
    Application.get_env(:avatar_backend, :gacha_watchlist_path) ||
      Path.join(gacha_data_dir(), "watchlist.json")
  end

  defp gacha_data_dir do
    Application.get_env(:avatar_backend, :gacha_data_dir) ||
      Path.expand("tmp/gacha", Application.app_dir(:avatar_backend, ".."))
  end

  defp persist(state) do
    path = persistence_path()
    File.mkdir_p!(Path.dirname(path))

    File.write!(
      path,
      Jason.encode!(%{"users" => state.by_user, "lastSeenCycle" => state.last_seen_cycle}, pretty: true)
    )

    state
  end

  defp load_persisted(state) do
    path = persistence_path()

    if File.exists?(path) do
      case File.read(path) do
        {:ok, body} ->
          case Jason.decode(body) do
            {:ok, %{"users" => users} = json} when is_map(users) ->
              %{
                state
                | by_user: users,
                  last_seen_cycle: Map.get(json, "lastSeenCycle", %{})
              }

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
