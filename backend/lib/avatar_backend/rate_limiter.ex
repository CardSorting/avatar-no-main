defmodule AvatarBackend.RateLimiter do
  use GenServer

  @window_ms 60_000
  @max_requests 30

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @impl true
  def init(_opts), do: {:ok, %{}}

  @doc """
  Returns :ok when the caller is under the per-UID request limit, otherwise {:error, :rate_limited}.
  """
  def allow(uid) when is_binary(uid) do
    GenServer.call(__MODULE__, {:allow, uid})
  end

  @impl true
  def handle_call({:allow, uid}, _from, state) do
    now = System.monotonic_time(:millisecond)
    {recent, rest} = Map.get(state, uid, []) |> Enum.split_with(fn ts -> now - ts < @window_ms end)

    if length(recent) >= @max_requests do
      {:reply, {:error, :rate_limited}, Map.put(state, uid, recent)}
    else
      {:reply, :ok, Map.put(state, uid, [now | recent] ++ rest)}
    end
  end
end
