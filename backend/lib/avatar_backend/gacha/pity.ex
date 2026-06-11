defmodule AvatarBackend.Gacha.Pity do
  @moduledoc """
  Per-user pity counters for featured banner pulls.

  Mirrors common gacha pity design:

  - **Soft pity** — SSR/UR weights increase as counters approach hard thresholds.
  - **Hard pity** — guarantees SSR+ at `hard_ssr` pulls; guarantees UR at `hard_ur` pulls.
  - Counters reset when the corresponding tier (or higher) is pulled.
  """
  use GenServer

  @default_config %{
    hard_ssr: 90,
    hard_ur: 200,
    soft_ssr_start: 75,
    soft_ur_start: 180
  }

  @default_drought %{
    threshold: 20,
    sr_multiplier: 2.5,
    ssr_multiplier: 1.3
  }

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc "Returns pity counters for a user (zeros for guests)."
  def get(nil), do: empty_state()
  def get(""), do: empty_state()

  def get(uid) when is_binary(uid) do
    GenServer.call(__MODULE__, {:get, uid})
  end

  @doc "Records a completed pull and updates pity counters."
  def record_pull(uid, tier) when is_binary(uid) and is_binary(tier) do
    GenServer.call(__MODULE__, {:record_pull, uid, String.downcase(tier)})
  end

  def record_pull(_uid, _tier), do: :ok

  @doc "Returns `\"ur\"`, `\"ssr\"`, or `nil` when hard pity should force a tier."
  def forced_tier(state) when is_map(state) do
    config = config()

    cond do
      state.pulls_since_ur + 1 >= config.hard_ur -> "ur"
      state.pulls_since_ssr + 1 >= config.hard_ssr -> "ssr"
      true -> nil
    end
  end

  @doc "Multiplies slot weight for a tier based on soft pity progress and SR drought relief."
  def weight_multiplier(state, tier) when is_map(state) and is_binary(tier) do
    soft_multiplier(state, tier) * drought_multiplier(state, tier)
  end

  def weight_multiplier(_state, _tier), do: 1.0

  @doc "Whether the user is in SR drought relief (many pulls without SR+)."
  def drought_active?(state) when is_map(state) do
    state.pulls_since_sr >= drought_config().threshold
  end

  def drought_active?(_), do: false

  @doc "Public pity summary for API / forge UI."
  def summary(uid) when is_binary(uid) do
    state = get(uid)
    config = config()

    %{
      pulls_since_ssr: state.pulls_since_ssr,
      pulls_since_ur: state.pulls_since_ur,
      total_pulls: state.total_pulls,
      hard_ssr_at: config.hard_ssr,
      hard_ur_at: config.hard_ur,
      soft_ssr_starts_at: config.soft_ssr_start,
      soft_ur_starts_at: config.soft_ur_start,
      next_hard_pity: next_hard_pity_label(state, config),
      ssr_progress_percent: progress_percent(state.pulls_since_ssr, config.hard_ssr),
      ur_progress_percent: progress_percent(state.pulls_since_ur, config.hard_ur),
      pulls_since_sr: state.pulls_since_sr,
      drought_threshold: drought_config().threshold,
      drought_active: drought_active?(state),
      drought_pulls_remaining: max(drought_config().threshold - state.pulls_since_sr, 0),
      forced_tier: forced_tier(state)
    }
  end

  @doc false
  def reset, do: GenServer.call(__MODULE__, :reset)

  @impl true
  def init(_opts) do
    {:ok, %{users: %{}, ready: false}}
  end

  @impl true
  def handle_call({:get, uid}, _from, state) do
    state = ensure_ready(state)
    {:reply, Map.get(state.users, uid, empty_state()), state}
  end

  def handle_call({:record_pull, uid, tier}, _from, state) do
    state = ensure_ready(state)
    current = Map.get(state.users, uid, empty_state())

    next =
      current
      |> Map.update!(:total_pulls, &(&1 + 1))
      |> Map.update!(:pulls_since_ssr, &(&1 + 1))
      |> Map.update!(:pulls_since_ur, &(&1 + 1))
      |> update_sr_drought_counter(tier)
      |> reset_counters_for_tier(tier)

    {:reply, :ok, state |> put_user(uid, next) |> persist()}
  end

  def handle_call(:reset, _from, _state) do
    File.rm(persistence_path())
    {:reply, :ok, %{users: %{}, ready: true}}
  end

  defp reset_counters_for_tier(state, tier) when tier in ["ur", "ssr", "sr", "r"] do
    state
    |> then(fn s ->
      if tier in ["ur", "ssr", "sr"], do: %{s | pulls_since_ssr: 0}, else: s
    end)
    |> then(fn s ->
      if tier == "ur", do: %{s | pulls_since_ur: 0}, else: s
    end)
  end

  defp reset_counters_for_tier(state, _tier), do: state

  defp update_sr_drought_counter(state, "r") do
    Map.update!(state, :pulls_since_sr, &(&1 + 1))
  end

  defp update_sr_drought_counter(state, _tier) do
    %{state | pulls_since_sr: 0}
  end

  defp soft_multiplier(state, tier) when tier in ["ur", "ssr"] do
    config = config()

    {since, soft_start, hard_at} =
      case tier do
        "ur" -> {state.pulls_since_ur, config.soft_ur_start, config.hard_ur}
        "ssr" -> {state.pulls_since_ssr, config.soft_ssr_start, config.hard_ssr}
      end

    if since >= soft_start and hard_at > soft_start do
      progress = (since - soft_start) / (hard_at - soft_start)
      1.0 + progress * 4.0
    else
      1.0
    end
  end

  defp soft_multiplier(_state, _tier), do: 1.0

  defp drought_multiplier(state, tier) do
    drought = drought_config()

    if drought_active?(state) do
      case tier do
        "sr" -> drought.sr_multiplier
        "ssr" -> drought.ssr_multiplier
        "ur" -> 1.1
        _ -> 1.0
      end
    else
      1.0
    end
  end

  defp empty_state do
    %{pulls_since_ssr: 0, pulls_since_ur: 0, pulls_since_sr: 0, total_pulls: 0}
  end

  defp put_user(state, uid, user_state) do
    %{state | users: Map.put(state.users, uid, user_state)}
  end

  defp ensure_ready(%{ready: true} = state), do: state

  defp ensure_ready(state) do
    load_or_seed(state) |> Map.put(:ready, true)
  end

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
    Application.get_env(:avatar_backend, :gacha_pity_path) ||
      Path.join(gacha_data_dir(), "pity.json")
  end

  defp gacha_data_dir do
    Application.get_env(:avatar_backend, :gacha_data_dir) ||
      Path.expand("tmp/gacha", Application.app_dir(:avatar_backend, ".."))
  end

  defp load_persisted do
    path = persistence_path()

    if File.exists?(path) do
      case File.read(path) do
        {:ok, body} ->
          case Jason.decode(body) do
            {:ok, %{"users" => users}} when is_map(users) ->
              {:ok, normalize_users(users)}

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

  defp normalize_users(users) do
    Map.new(users, fn {uid, counters} ->
      {uid,
       %{
         pulls_since_ssr: int_field(counters, "pulls_since_ssr", 0),
         pulls_since_ur: int_field(counters, "pulls_since_ur", 0),
         pulls_since_sr: int_field(counters, "pulls_since_sr", 0),
         total_pulls: int_field(counters, "total_pulls", 0)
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
    Map.merge(@default_config, Application.get_env(:avatar_backend, :gacha_pity, %{}))
  end

  defp drought_config do
    Map.merge(@default_drought, Application.get_env(:avatar_backend, :gacha_drought, %{}))
  end

  defp next_hard_pity_label(state, config) do
    cond do
      state.pulls_since_ur + 1 >= config.hard_ur ->
        "UR guaranteed on this pull"

      state.pulls_since_ssr + 1 >= config.hard_ssr ->
        "SSR+ guaranteed on this pull"

      state.pulls_since_ur >= config.soft_ur_start ->
        "UR soft pity active"

      state.pulls_since_ssr >= config.soft_ssr_start ->
        "SSR soft pity active"

      true ->
        "SSR+ in #{config.hard_ssr - state.pulls_since_ssr} pulls · UR in #{config.hard_ur - state.pulls_since_ur} pulls"
    end
  end

  defp progress_percent(since, hard_at) when hard_at > 0 do
    Float.round(min(since / hard_at * 100, 100.0), 1)
  end

  defp progress_percent(_since, _hard_at), do: 0.0
end
