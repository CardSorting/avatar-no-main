defmodule AvatarBackend.RateLimiter do
  use GenServer

  @call_timeout 5_000

  @scopes %{
    default: %{window_ms: 60_000, max_requests: 30},
    bid: %{window_ms: 60_000, max_requests: 15}
  }

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @impl true
  def init(_opts), do: {:ok, %{}}

  @doc """
  Returns :ok when the caller is under the per-UID request limit, otherwise {:error, :rate_limited}.
  """
  def allow(uid, scope \\ :default) when is_binary(uid) and is_atom(scope) do
    GenServer.call(__MODULE__, {:allow, uid, scope}, @call_timeout)
  end

  @doc false
  def reset do
    GenServer.call(__MODULE__, :reset, @call_timeout)
  end

  @impl true
  def handle_call({:allow, uid, scope}, _from, state) do
    %{window_ms: window_ms, max_requests: max_requests} =
      Map.fetch!(@scopes, scope)

    key = {uid, scope}
    now = System.monotonic_time(:millisecond)

    {recent, rest} =
      Map.get(state, key, [])
      |> Enum.split_with(fn ts -> now - ts < window_ms end)

    if length(recent) >= max_requests do
      {:reply, {:error, :rate_limited}, Map.put(state, key, recent)}
    else
      {:reply, :ok, Map.put(state, key, [now | recent] ++ rest)}
    end
  end

  def handle_call(:reset, _from, _state) do
    {:reply, :ok, %{}}
  end
end
