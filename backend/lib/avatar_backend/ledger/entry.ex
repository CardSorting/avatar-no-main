defmodule AvatarBackend.Ledger.Entry do
  @moduledoc """
  Immutable ledger entry with hash-chained integrity.

  Each entry records balanced signed postings. The sum of all posting amounts in
  an entry must be zero, mirroring double-entry bookkeeping.
  """
  alias AvatarBackend.Ledger.Accounts

  @type posting :: %{
          account: String.t(),
          amount: integer()
        }

  @type t :: %{
          seq: pos_integer(),
          prev_hash: String.t(),
          tx_id: String.t(),
          timestamp: String.t(),
          type: String.t(),
          postings: [posting()],
          metadata: map(),
          hash: String.t()
        }

  @genesis_hash String.duplicate("0", 64)

  def genesis_hash, do: @genesis_hash

  def build(seq, prev_hash, tx_id, type, postings, metadata \\ %{}) do
    with :ok <- validate_postings(postings),
         :ok <- validate_tx_id(tx_id),
         :ok <- validate_type(type) do
      timestamp = DateTime.utc_now() |> DateTime.truncate(:microsecond) |> DateTime.to_iso8601()

      entry_without_hash = %{
        seq: seq,
        prev_hash: prev_hash,
        tx_id: tx_id,
        timestamp: timestamp,
        type: type,
        postings: normalize_postings(postings),
        metadata: normalize_metadata(metadata)
      }

      hash = compute_hash(entry_without_hash)
      {:ok, Map.put(entry_without_hash, :hash, hash)}
    end
  end

  def compute_hash(entry) do
    entry
    |> Map.drop([:hash])
    |> canonical_map()
    |> canonical_json()
    |> then(&:crypto.hash(:sha256, &1))
    |> Base.encode16(case: :lower)
  end

  def verify_postings(postings) when is_list(postings) do
    if postings_balanced?(postings) do
      :ok
    else
      {:error, :unbalanced_postings}
    end
  end

  def postings_balanced?(postings) when is_list(postings) do
    Enum.reduce(postings, 0, fn posting, sum ->
      sum + Map.fetch!(posting, :amount)
    end) == 0
  end

  def to_jsonl(entry) do
    entry
    |> serialize()
    |> canonical_json()
  end

  def from_jsonl(line) when is_binary(line) do
    case Jason.decode(line) do
      {:ok, map} -> deserialize(map)
      error -> error
    end
  end

  defp validate_postings(postings) when is_list(postings) and postings != [] do
    cond do
      not Enum.all?(postings, &valid_posting?/1) ->
        {:error, :invalid_posting}

      not postings_balanced?(postings) ->
        {:error, :unbalanced_postings}

      true ->
        :ok
    end
  end

  defp validate_postings(_), do: {:error, :invalid_posting}

  defp valid_posting?(%{account: account, amount: amount})
       when is_binary(account) and is_integer(amount) and amount != 0 do
    Accounts.valid?(account)
  end

  defp valid_posting?(_), do: false

  defp validate_tx_id(tx_id) when is_binary(tx_id) and tx_id != "", do: :ok
  defp validate_tx_id(_), do: {:error, :invalid_tx_id}

  defp validate_type(type)
       when type in [
              "grant",
              "purchase",
              "spend",
              "refund",
              "adjustment",
              "transfer",
              "marketplace_bid",
              "marketplace_sale"
            ],
       do: :ok

  defp validate_type(_), do: {:error, :invalid_type}

  defp normalize_postings(postings) do
    Enum.map(postings, fn %{account: account, amount: amount} ->
      %{account: account, amount: amount}
    end)
  end

  defp normalize_metadata(metadata) when is_map(metadata) do
    metadata
    |> Enum.reject(fn {_key, value} -> is_nil(value) end)
    |> Map.new()
  end

  defp normalize_metadata(_), do: %{}

  defp canonical_map(entry) do
    %{
      "metadata" => entry.metadata |> stringify_map(),
      "postings" => Enum.map(entry.postings, &posting_to_map/1),
      "prev_hash" => entry.prev_hash,
      "seq" => entry.seq,
      "timestamp" => entry.timestamp,
      "tx_id" => entry.tx_id,
      "type" => entry.type
    }
  end

  defp posting_to_map(%{account: account, amount: amount}) do
    %{"account" => account, "amount" => amount}
  end

  defp stringify_map(map) when is_map(map) do
    Map.new(map, fn {key, value} ->
      {to_string(key), stringify_value(value)}
    end)
  end

  defp stringify_value(value) when is_map(value), do: stringify_map(value)
  defp stringify_value(value) when is_atom(value), do: Atom.to_string(value)
  defp stringify_value(value), do: value

  defp serialize(entry) do
    %{
      "hash" => entry.hash,
      "metadata" => entry.metadata |> stringify_map(),
      "postings" => Enum.map(entry.postings, &posting_to_map/1),
      "prev_hash" => entry.prev_hash,
      "seq" => entry.seq,
      "timestamp" => entry.timestamp,
      "tx_id" => entry.tx_id,
      "type" => entry.type
    }
  end

  defp deserialize(map) do
    with {:ok, postings} <- decode_postings(map["postings"]),
         {:ok, metadata} <- decode_metadata(map["metadata"]) do
      entry = %{
        seq: map["seq"],
        prev_hash: map["prev_hash"],
        tx_id: map["tx_id"],
        timestamp: map["timestamp"],
        type: map["type"],
        postings: postings,
        metadata: metadata,
        hash: map["hash"]
      }

      if compute_hash(entry) == entry.hash do
        {:ok, entry}
      else
        {:error, :hash_mismatch}
      end
    end
  end

  defp decode_postings(postings) when is_list(postings) do
    postings
    |> Enum.map(fn
      %{"account" => account, "amount" => amount} ->
        %{account: account, amount: amount}

      _ ->
        :invalid
    end)
    |> case do
      [_ | _] = decoded ->
        if Enum.all?(decoded, &valid_posting?/1) do
          {:ok, decoded}
        else
          {:error, :invalid_posting}
        end

      _ ->
        {:error, :invalid_posting}
    end
  end

  defp decode_postings(_), do: {:error, :invalid_posting}

  defp decode_metadata(metadata) when is_map(metadata), do: {:ok, metadata}
  defp decode_metadata(_), do: {:ok, %{}}

  defp canonical_json(value) do
    value
    |> sort_keys()
    |> Jason.encode!()
  end

  defp sort_keys(map) when is_map(map) do
    map
    |> Enum.sort_by(fn {key, _value} -> to_string(key) end)
    |> Map.new(fn {key, value} -> {to_string(key), sort_keys(value)} end)
  end

  defp sort_keys(list) when is_list(list), do: Enum.map(list, &sort_keys/1)
  defp sort_keys(value), do: value
end
