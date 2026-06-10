defmodule AvatarBackend.Ledger.Journal do
  @moduledoc """
  Append-only journal operations: load, persist, verify, and balance projection.
  """
  alias AvatarBackend.Ledger.{Accounts, Entry, Policy}

  @type state :: %{
          entries: [Entry.t()],
          balances: %{String.t() => integer()},
          tx_index: %{String.t() => Entry.t()}
        }

  def initial_state, do: %{entries: [], balances: %{}, tx_index: %{}}

  def load_entries(entries) when is_list(entries) do
    state =
      Enum.reduce(entries, initial_state(), fn entry, acc ->
        apply_entry(acc, entry)
      end)

    verify_chain(state)
  end

  def load(path) do
    if File.exists?(path) do
      path
      |> File.stream!([], :line)
      |> Enum.reduce_while({:ok, []}, fn line, {:ok, entries} ->
        line = String.trim(line)

        if line == "" do
          {:cont, {:ok, entries}}
        else
          case Entry.from_jsonl(line) do
            {:ok, entry} -> {:cont, {:ok, entries ++ [entry]}}
            {:error, reason} -> {:halt, {:error, reason}}
          end
        end
      end)
      |> case do
        {:ok, entries} -> load_entries(entries)
        error -> error
      end
    else
      {:ok, initial_state()}
    end
  end

  def append_line(path, entry) do
    File.mkdir_p!(Path.dirname(path))
    File.write!(path, Entry.to_jsonl(entry) <> "\n", [:append])
    :ok
  end

  def build_next_entry(state, tx_id, type, postings, metadata \\ %{}) do
    prev_hash =
      case List.last(state.entries) do
        nil -> Entry.genesis_hash()
        %{hash: hash} -> hash
      end

    seq = length(state.entries) + 1
    Entry.build(seq, prev_hash, tx_id, type, postings, metadata)
  end

  def validate_append(state, entry) do
    with :ok <- verify_next_entry(state, entry),
         :ok <- Policy.validate_append(state, entry) do
      :ok
    end
  end

  def append(state, entry) do
    with :ok <- validate_append(state, entry) do
      commit_append(state, entry)
    end
  end

  def commit_append(state, entry), do: {:ok, apply_entry(state, entry)}

  def append_new(state, tx_id, type, postings, metadata \\ %{}) do
    with {:ok, entry} <- build_next_entry(state, tx_id, type, postings, metadata) do
      append(state, entry)
    end
  end

  def get_balance(state, account) do
    Map.get(state.balances, account, 0)
  end

  def get_entry(state, tx_id) do
    Map.get(state.tx_index, tx_id)
  end

  def verify_chain(state) do
    entries = state.entries

    result =
      entries
      |> Enum.with_index(1)
      |> Enum.reduce_while(:ok, fn {entry, expected_seq}, acc ->
        cond do
          entry.seq != expected_seq ->
            {:halt, {:error, {:invalid_sequence, entry.seq, expected_seq}}}

          expected_seq == 1 and entry.prev_hash != Entry.genesis_hash() ->
            {:halt, {:error, {:invalid_prev_hash, entry.seq}}}

          expected_seq > 1 ->
            previous = Enum.at(entries, expected_seq - 2)

            cond do
              entry.prev_hash != previous.hash ->
                {:halt, {:error, {:broken_chain, entry.seq}}}

              Entry.compute_hash(entry) != entry.hash ->
                {:halt, {:error, {:hash_mismatch, entry.seq}}}

              not Entry.postings_balanced?(entry.postings) ->
                {:halt, {:error, {:unbalanced_postings, entry.seq}}}

              true ->
                {:cont, acc}
            end

          Entry.compute_hash(entry) != entry.hash ->
            {:halt, {:error, {:hash_mismatch, entry.seq}}}

          not Entry.postings_balanced?(entry.postings) ->
            {:halt, {:error, {:unbalanced_postings, entry.seq}}}

          true ->
            {:cont, acc}
        end
      end)

    case result do
      :ok ->
        if user_balances_negative?(state.balances) do
          {:error, :negative_user_balance}
        else
          {:ok, state}
        end

      error ->
        error
    end
  end

  def persist(path, state) do
    File.mkdir_p!(Path.dirname(path))

    contents =
      state.entries
      |> Enum.map(&Entry.to_jsonl/1)
      |> Enum.join("\n")

    contents =
      if contents == "" do
        contents
      else
        contents <> "\n"
      end

    :ok = File.write!(path, contents)
    :ok
  end

  defp verify_next_entry(state, entry) do
    expected_seq = length(state.entries) + 1
    prev_hash = if expected_seq == 1, do: Entry.genesis_hash(), else: List.last(state.entries).hash

    cond do
      Map.has_key?(state.tx_index, entry.tx_id) ->
        {:error, :duplicate_tx_id}

      user_balances_negative?(state.balances) ->
        {:error, :corrupt_journal}

      entry.seq != expected_seq ->
        {:error, :invalid_sequence}

      entry.prev_hash != prev_hash ->
        {:error, :broken_chain}

      Entry.compute_hash(entry) != entry.hash ->
        {:error, :hash_mismatch}

      not Entry.postings_balanced?(entry.postings) ->
        {:error, :unbalanced_postings}

      true ->
        :ok
    end
  end

  defp user_balances_negative?(balances) when is_map(balances) do
    Enum.any?(balances, fn {account, balance} ->
      Accounts.user?(account) and balance < 0
    end)
  end

  defp apply_entry(state, entry) do
    balances =
      Enum.reduce(entry.postings, state.balances, fn %{account: account, amount: amount}, acc ->
        Map.update(acc, account, amount, &(&1 + amount))
      end)

    %{
      state
      | entries: state.entries ++ [entry],
        balances: balances,
        tx_index: Map.put(state.tx_index, entry.tx_id, entry)
    }
  end
end
