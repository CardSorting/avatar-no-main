defmodule AvatarBackend.Idempotency do
  @moduledoc """
  Tracks in-flight avatar requests and caches successful responses so retries
  with the same idempotency key return the original result without double billing.
  """
  use GenServer

  @ttl_ms 300_000

  def start_link(_opts) do
    GenServer.start_link(__MODULE__, %{}, name: __MODULE__)
  end

  @doc """
  Starts or resumes an idempotent request.

  Returns:
  - `{:ok, :new}` on first use
  - `{:ok, {:cached, response}}` when a prior successful response exists
  - `{:error, :in_flight}` when the same key is still processing
  """
  def begin(uid, key) when is_binary(uid) and is_binary(key) do
    begin(uid, key, nil)
  end

  def begin(_uid, _key), do: {:ok, :new}

  @doc """
  Starts or resumes an idempotent request, binding the key to a request
  fingerprint when one is supplied.

  Reusing a key with a different fingerprint returns
  `{:error, :key_reused_with_different_request}`.
  """
  def begin(uid, key, fingerprint) when is_binary(uid) and is_binary(key) do
    GenServer.call(__MODULE__, {:begin, uid, key, fingerprint})
  end

  def begin(_uid, _key, _fingerprint), do: {:ok, :new}

  @doc """
  Stores a successful response for later replays.
  """
  def complete(uid, key, response) when is_binary(uid) and is_binary(key) and is_map(response) do
    GenServer.call(__MODULE__, {:complete, uid, key, response})
  end

  def complete(_uid, _key, _response), do: :ok

  @doc """
  Clears an in-flight reservation after a failed attempt.
  """
  def release(uid, key) when is_binary(uid) and is_binary(key) do
    GenServer.call(__MODULE__, {:release, uid, key})
  end

  def release(_uid, _key), do: :ok

  @impl true
  def init(state), do: {:ok, state}

  @impl true
  def handle_call({:begin, uid, key}, from, state) do
    handle_call({:begin, uid, key, nil}, from, state)
  end

  def handle_call({:begin, uid, key, fingerprint}, _from, state) do
    now = System.monotonic_time(:millisecond)
    cleaned = prune(state, now)
    composite = composite_key(uid, key)

    case Map.get(cleaned, composite) do
      %{fingerprint: existing} when existing != fingerprint ->
        {:reply, {:error, :key_reused_with_different_request}, cleaned}

      %{status: :completed, response: response} ->
        {:reply, {:ok, {:cached, response}}, cleaned}

      %{status: :in_flight} ->
        {:reply, {:error, :in_flight}, cleaned}

      _ ->
        entry = %{status: :in_flight, fingerprint: fingerprint, expires_at: now + @ttl_ms}
        {:reply, {:ok, :new}, Map.put(cleaned, composite, entry)}
    end
  end

  @impl true
  def handle_call({:complete, uid, key, response}, _from, state) do
    now = System.monotonic_time(:millisecond)
    cleaned = prune(state, now)
    composite = composite_key(uid, key)

    entry =
      case Map.get(cleaned, composite) do
        %{fingerprint: fingerprint} ->
          %{
            status: :completed,
            response: response,
            fingerprint: fingerprint,
            expires_at: now + @ttl_ms
          }

        _ ->
          %{status: :completed, response: response, fingerprint: nil, expires_at: now + @ttl_ms}
      end

    {:reply, :ok, Map.put(cleaned, composite, entry)}
  end

  @impl true
  def handle_call({:release, uid, key}, _from, state) do
    composite = composite_key(uid, key)

    case Map.get(state, composite) do
      %{status: :in_flight} ->
        {:reply, :ok, Map.delete(state, composite)}

      _ ->
        {:reply, :ok, state}
    end
  end

  defp composite_key(uid, key), do: "#{uid}:#{key}"

  defp prune(state, now) do
    Map.filter(state, fn {_key, entry} -> entry.expires_at > now end)
  end
end
