defmodule AvatarBackend.Ledger do
  @moduledoc """
  Cryptographic double-entry credit ledger.

  Transactions are append-only, hash-chained records with balanced signed postings.
  Balances are always derived from the journal projection and verified on load.
  """
  use GenServer

  require Logger

  alias AvatarBackend.Ledger.{Journal, Store}

  @record_retry_errors [:stale_journal, :broken_chain, :invalid_sequence]

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc """
  Records a balanced transaction. Duplicate `tx_id` values return the existing entry.
  """
  def record(tx_id, type, postings, metadata \\ %{})
      when is_binary(tx_id) and is_binary(type) and is_list(postings) do
    GenServer.call(__MODULE__, {:record, tx_id, type, postings, metadata})
  end

  @doc "Returns the projected balance for an account."
  def balance(account) when is_binary(account), do: GenServer.call(__MODULE__, {:balance, account})

  @doc "Returns a prior entry by transaction id, if present."
  def get_entry(tx_id) when is_binary(tx_id), do: GenServer.call(__MODULE__, {:get_entry, tx_id})

  @doc "Lists ledger entries, optionally filtered by account."
  def list_entries(opts \\ []) do
    GenServer.call(__MODULE__, {:list_entries, opts})
  end

  @doc "Verifies hash-chain integrity and posting balance for the full journal."
  def verify, do: GenServer.call(__MODULE__, :verify)

  @doc "Returns ledger health metadata for observability endpoints."
  def status, do: GenServer.call(__MODULE__, :status)

  @doc "Returns the configured ledger persistence backend."
  def store_impl, do: Store.impl()

  @doc false
  def reset, do: GenServer.call(__MODULE__, :reset)

  @impl true
  def init(_opts) do
    case store().load() do
      {:ok, journal} ->
        {:ok, %{journal: journal}}

      {:error, reason} ->
        Logger.error("Ledger integrity check failed on startup: #{inspect(reason)}")
        {:stop, {:ledger_corrupt, reason}}
    end
  end

  @impl true
  def handle_call({:record, tx_id, type, postings, metadata}, _from, state) do
    case do_record(state, tx_id, type, postings, metadata, :retry) do
      {:ok, entry, state} -> {:reply, {:ok, entry}, state}
      {:error, reason} -> {:reply, {:error, reason}, state}
    end
  end

  def handle_call({:balance, account}, _from, %{journal: journal} = state) do
    {:reply, Journal.get_balance(journal, account), state}
  end

  def handle_call({:get_entry, tx_id}, _from, %{journal: journal} = state) do
    {:reply, Journal.get_entry(journal, tx_id), state}
  end

  def handle_call({:list_entries, opts}, _from, %{journal: journal} = state) do
    account = Keyword.get(opts, :account)
    limit = Keyword.get(opts, :limit)

    entries =
      journal.entries
      |> maybe_filter_account(account)
      |> maybe_limit(limit)

    {:reply, entries, state}
  end

  def handle_call(:verify, _from, %{journal: journal} = state) do
    {:reply, Journal.verify_chain(journal), state}
  end

  def handle_call(:status, _from, %{journal: journal} = state) do
    {:reply, build_status(journal), state}
  end

  def handle_call(:reset, _from, _state) do
    :ok = store().reset()
    {:reply, :ok, %{journal: Journal.initial_state()}}
  end

  defp do_record(state, tx_id, type, postings, metadata, retry_mode) do
    %{journal: journal} = state

    case Journal.get_entry(journal, tx_id) do
      %{} = existing ->
        {:ok, existing, state}

      nil ->
        with {:ok, state} <- maybe_reconcile(state),
             journal = state.journal,
             {:ok, entry} <- Journal.build_next_entry(journal, tx_id, type, postings, metadata),
             :ok <- Journal.validate_append(journal, entry),
             :ok <- store().append(entry),
             {:ok, updated} <- Journal.commit_append(journal, entry) do
          {:ok, entry, %{state | journal: updated}}
        else
          {:error, reason} when reason in @record_retry_errors and retry_mode == :retry ->
            Logger.warning("Ledger record retrying after #{inspect(reason)} for #{tx_id}")
            do_record(reload_state(state), tx_id, type, postings, metadata, :no_retry)

          {:error, reason} ->
            {:error, reason}
        end
    end
  end

  defp maybe_reconcile(%{journal: journal} = state) do
    if Store.impl() == AvatarBackend.Ledger.Store.Firestore do
      local_seq = length(journal.entries)

      case AvatarBackend.Ledger.Store.Firestore.get_head() do
        {:ok, %{seq: seq}} when seq != local_seq ->
          reload_state(state)

        _ ->
          {:ok, state}
      end
    else
      {:ok, state}
    end
  end

  defp reload_state(state) do
    case store().load() do
      {:ok, journal} -> {:ok, %{state | journal: journal}}
      {:error, reason} -> {:error, reason}
    end
  end

  defp build_status(journal) do
    head = List.last(journal.entries)

    %{
      store: store_name(),
      entries: length(journal.entries),
      head_seq: head && head.seq,
      head_hash: head && head.hash,
      integrity: integrity_status(journal),
      connectivity: connectivity_status()
    }
  end

  defp integrity_status(journal) do
    case Journal.verify_chain(journal) do
      {:ok, _} -> "ok"
      {:error, reason} -> inspect(reason)
    end
  end

  defp connectivity_status do
    case Store.impl() do
      AvatarBackend.Ledger.Store.Firestore ->
        case AvatarBackend.Ledger.Store.Firestore.connectivity() do
          :ok -> "ok"
          {:error, reason} -> inspect(reason)
        end

      _ ->
        "local"
    end
  end

  defp store_name do
    case Store.impl() do
      AvatarBackend.Ledger.Store.Firestore -> "firestore"
      AvatarBackend.Ledger.Store.File -> "file"
      other -> inspect(other)
    end
  end

  defp maybe_filter_account(entries, nil), do: entries

  defp maybe_filter_account(entries, account) do
    Enum.filter(entries, fn entry ->
      Enum.any?(entry.postings, &(&1.account == account))
    end)
  end

  defp maybe_limit(entries, nil), do: entries
  defp maybe_limit(entries, limit) when is_integer(limit) and limit > 0, do: Enum.take(entries, -limit)

  defp store, do: Store.impl()
end
