defmodule AvatarBackend.Gacha.SrFloor do
  @moduledoc """
  SR+ floor welfare track — industry-style 10-pull SR guarantee (4-star floor).

  Separate from spark (SSR+ welfare) and pity (hard SSR/UR thresholds). Every pull
  without SR or higher earns floor progress; at threshold the next pull is
  guaranteed SR+ from remaining featured stock.
  """
  use GenServer

  @default_config %{
    threshold: 10,
    guarantee_tier: "sr"
  }

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc "Returns floor state for a user."
  def get(uid) when is_binary(uid), do: GenServer.call(__MODULE__, {:get, uid})
  def get(_), do: empty_state()

  @doc "Records a pull and returns updated floor state."
  def record_pull(uid, tier) when is_binary(uid) do
    GenServer.call(__MODULE__, {:record_pull, uid, normalize_tier(tier)})
  end

  def record_pull(_uid, _tier), do: empty_state()

  @doc "Whether SR+ floor guarantee should force SR+ on this pull."
  def guarantee_active?(uid) when is_binary(uid) do
    state = get(uid)
    state.points >= config().threshold
  end

  def guarantee_active?(_), do: false

  @doc "Public summary for API surfaces."
  def summary(uid) when is_binary(uid) do
    state = get(uid)

    %{
      points: state.points,
      threshold: config().threshold,
      pulls_to_floor: max(config().threshold - state.points, 0),
      guarantee_ready: state.points >= config().threshold,
      guarantee_tier: config().guarantee_tier,
      total_floor_triggers: state.total_triggers
    }
  end

  @doc false
  def reset, do: GenServer.call(__MODULE__, :reset)

  @impl true
  def init(_opts), do: {:ok, %{users: %{}, ready: false}}

  @impl true
  def handle_call({:get, uid}, _from, state) do
    state = ensure_ready(state)
    {:reply, Map.get(state.users, uid, empty_state()), state}
  end

  def handle_call({:record_pull, uid, tier}, _from, state) do
    state = ensure_ready(state)
    current = Map.get(state.users, uid, empty_state())
    guarantee_used? = current.points >= config().threshold

    next =
      current
      |> Map.update!(:total_pulls, &(&1 + 1))
      |> then(fn s ->
        if guarantee_used? or tier in ["ur", "ssr", "sr"] do
          %{s | points: 0}
        else
          Map.update!(s, :points, &(&1 + 1))
        end
      end)
      |> then(fn s ->
        if guarantee_used?, do: Map.update!(s, :total_triggers, &(&1 + 1)), else: s
      end)

    {:reply, next, state |> put_user(uid, next) |> persist()}
  end

  def handle_call(:reset, _from, _state) do
    File.rm(persistence_path())
    {:reply, :ok, %{users: %{}, ready: true}}
  end

  defp empty_state do
    %{points: 0, total_pulls: 0, total_triggers: 0}
  end

  defp put_user(state, uid, user_state) do
    %{state | users: Map.put(state.users, uid, user_state)}
  end

  defp ensure_ready(%{ready: true} = state), do: state
  defp ensure_ready(state), do: load_or_seed(state) |> Map.put(:ready, true)

  defp load_or_seed(state) do
    case load_persisted() do
      {:ok, users} -> %{state | users: users}
      :missing -> state
    end
  end

  defp persist(%{users: users} = state) do
    path = persistence_path()
    File.mkdir_p!(Path.dirname(path))
    File.write!(path, Jason.encode!(%{"users" => users}, pretty: true))
    state
  end

  defp persistence_path do
    Application.get_env(:avatar_backend, :gacha_sr_floor_path) ||
      Path.join(gacha_data_dir(), "sr_floor.json")
  end

  defp gacha_data_dir do
    Application.get_env(:avatar_backend, :gacha_data_dir) ||
      Path.expand("tmp/gacha", Application.app_dir(:avatar_backend, ".."))
  end

  defp load_persisted do
    path = persistence_path()

    if File.exists?(path) do
      with {:ok, body} <- File.read(path),
           {:ok, %{"users" => users}} when is_map(users) <- Jason.decode(body) do
        {:ok, normalize_users(users)}
      else
        _ -> :missing
      end
    else
      :missing
    end
  end

  defp normalize_users(users) do
    Map.new(users, fn {uid, data} ->
      {uid,
       %{
         points: int_field(data, "points", 0),
         total_pulls: int_field(data, "total_pulls", 0),
         total_triggers: int_field(data, "total_triggers", 0)
       }}
    end)
  end

  defp int_field(map, key, default) do
    case Map.get(map, key) do
      value when is_integer(value) and value >= 0 -> value
      _ -> default
    end
  end

  defp config do
    Map.merge(@default_config, Application.get_env(:avatar_backend, :gacha_sr_floor, %{}))
  end

  defp normalize_tier(tier) when is_binary(tier), do: String.downcase(tier)
  defp normalize_tier(_), do: "r"
end
