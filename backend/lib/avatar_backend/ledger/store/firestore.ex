defmodule AvatarBackend.Ledger.Store.Firestore do
  @moduledoc """
  Firestore-backed append-only ledger store for production.

  Collections:
  - `ledger_entries/{tx_id}` — hash-chained journal entries (server write only)
  - `ledger_accounts/{account_id}` — projected balances for Firebase client reads
  - `ledger_meta/head` — latest sequence and hash pointer
  """
  @behaviour AvatarBackend.Ledger.Store

  require Logger

  alias AvatarBackend.Firestore.Rest
  alias AvatarBackend.Ledger.{Accounts, Entry, Journal}

  @entries "ledger_entries"
  @accounts "ledger_accounts"
  @meta "ledger_meta"
  @head_id "head"

  @impl true
  def load do
    with {:ok, rows} <- query_entries_ordered(),
         {:ok, entries} <- decode_rows(rows),
         {:ok, state} <- Journal.load_entries(entries) do
      {:ok, state}
    else
      {:error, reason} -> {:error, reason}
      _ -> {:error, :firestore_unavailable}
    end
  end

  @impl true
  def append(entry) do
    case Rest.get_document(@entries, entry.tx_id) do
      {:ok, _} ->
        :ok

      :error ->
        with {:ok, head} <- get_head(),
             :ok <- validate_chain_continuation(entry, head),
             writes <- build_commit_writes(entry, head),
             :ok <- commit_writes(writes) do
          :ok
        else
          {:error, :already_exists} -> :ok
          {:error, :stale_journal} = error -> error
          error -> log_error("append #{entry.tx_id}", error)
        end
    end
  end

  @impl true
  def reset do
    unless Application.get_env(:avatar_backend, :allow_ledger_reset, false) do
      Logger.warning("Ledger Firestore reset is disabled outside tests")
    end

    :ok
  end

  @doc "Returns the current ledger head pointer from Firestore."
  def get_head do
    case Rest.get_document(@meta, @head_id) do
      {:ok, document} ->
        fields = Rest.fields(document)

        {:ok,
         %{
           seq: Rest.int(fields, "seq") || 0,
           hash: Rest.str(fields, "hash") || Entry.genesis_hash(),
           tx_id: Rest.str(fields, "tx_id"),
           update_time: Rest.update_time(document)
         }}

      :error ->
        {:ok,
         %{
           seq: 0,
           hash: Entry.genesis_hash(),
           tx_id: nil,
           update_time: nil
         }}
    end
  end

  @doc "Checks Firestore admin connectivity for the ledger."
  def connectivity do
    case Rest.authed_request(:get, Rest.base_url(), nil) do
      {:ok, {{_, status, _}, _h, _b}} when status in 200..499 -> :ok
      {:error, {:service_account_unconfigured, _}} -> {:error, :service_account_unconfigured}
      other -> {:error, other}
    end
  end

  @doc "Updates a projected account balance document for Firebase clients."
  def upsert_account(account_id, balance, opts \\ []) when is_binary(account_id) do
    uid = Keyword.get(opts, :uid)
    tier = Keyword.get(opts, :tier)
    credits_limit = Keyword.get(opts, :credits_limit)

    fields =
      Rest.encode_attrs(%{
        account_id: account_id,
        balance: balance,
        uid: uid,
        tier: tier,
        credits_limit: credits_limit,
        updated_at: DateTime.utc_now()
      })

    patch(@accounts, account_id, fields)
  end

  @doc "Returns subscription credits from a Firebase user profile when present."
  def get_user_subscription(uid) when is_binary(uid) do
    case Rest.get_document("users", uid) do
      {:ok, document} ->
        subscription = Rest.map_value(Rest.fields(document), "subscription")

        credits_remaining = int_field(subscription, "creditsRemaining")
        credits_limit = int_field(subscription, "creditsLimit")
        tier = str_field(subscription, "tier")

        if is_nil(credits_remaining) and is_nil(credits_limit) and is_nil(tier) do
          :error
        else
          {:ok,
           %{
             credits_remaining: credits_remaining,
             credits_limit: credits_limit,
             tier: tier
           }}
        end

      :error ->
        :error
    end
  end

  @doc "Mirrors the ledger balance into `users/{uid}.subscription.creditsRemaining`."
  def sync_user_subscription(uid, balance) when is_binary(uid) and is_integer(balance) do
    case Rest.get_document("users", uid) do
      {:ok, document} ->
        fields = Rest.fields(document)
        subscription = Rest.map_value(fields, "subscription")

        merged =
          subscription
          |> merge_subscription_field("creditsRemaining", balance)
          |> merge_subscription_field("creditsLimit", int_field(subscription, "creditsLimit"))
          |> merge_subscription_field("tier", str_field(subscription, "tier"))
          |> merge_subscription_field("planName", str_field(subscription, "planName"))
          |> merge_subscription_field("priceMonthly", int_field(subscription, "priceMonthly"))
          |> merge_subscription_field("status", str_field(subscription, "status") || "active")
          |> merge_subscription_field("autoRenew", bool_field(subscription, "autoRenew") || false)

        mask = "updateMask.fieldPaths=subscription"
        url = "#{Rest.document_url("users", uid)}?#{mask}"

        body =
          %{
            "fields" => %{
              "subscription" => %{"mapValue" => %{"fields" => merged}}
            }
          }
          |> Jason.encode!()

        case Rest.authed_request(:patch, url, body) do
          {:ok, {{_, status, _}, _h, _b}} when status in 200..299 -> :ok
          other -> log_error("sync_user_subscription #{uid}", other)
        end

      :error ->
        Logger.warning("Ledger sync skipped: Firebase user profile users/#{uid} not found")
        :ok
    end
  end

  # --- commit assembly ---------------------------------------------------------

  defp build_commit_writes(entry, head) do
    account_writes = account_projection_writes(entry)

    entry_write = %{
      "update" => document(@entries, entry.tx_id, entry_fields(entry)),
      "currentDocument" => %{"exists" => false}
    }

    head_write =
      if head.seq == 0 do
        %{
          "update" => document(@meta, @head_id, head_fields(entry)),
          "currentDocument" => %{"exists" => false}
        }
      else
        %{
          "update" => document(@meta, @head_id, head_fields(entry)),
          "currentDocument" => %{
            "exists" => true,
            "updateTime" => head.update_time
          },
          "updateMask" => %{"fieldPaths" => ["seq", "hash", "tx_id", "updated_at"]}
        }
      end

    [entry_write, head_write | account_writes]
  end

  defp account_projection_writes(entry) do
    uid = entry_uid(entry)

    Enum.map(entry.postings, fn %{account: account, amount: amount} ->
      metadata =
        %{account_id: account, updated_at: DateTime.utc_now()}
        |> maybe_put_user_account_metadata(account, entry, uid)

      field_paths = metadata |> Map.keys() |> Enum.map(&Atom.to_string/1)

      %{
        "update" => %{
          "name" => Rest.document_name(@accounts, account),
          "fields" => Rest.encode_attrs(metadata)
        },
        "updateMask" => %{"fieldPaths" => field_paths},
        "updateTransforms" => [
          %{
            "fieldPath" => "balance",
            "increment" => %{"integerValue" => Integer.to_string(amount)}
          }
        ]
      }
    end)
  end

  defp maybe_put_user_account_metadata(metadata, account, entry, uid) do
    if Accounts.user?(account) and is_binary(uid) do
      metadata
      |> Map.put(:uid, uid)
      |> maybe_put_metadata_int(:credits_limit, entry_metadata_int(entry, :credits_limit))
      |> maybe_put_metadata_string(:tier, entry_metadata_string(entry, :tier))
    else
      metadata
    end
  end

  defp maybe_put_metadata_int(metadata, key, value) when is_integer(value),
    do: Map.put(metadata, key, value)

  defp maybe_put_metadata_int(metadata, _key, _value), do: metadata

  defp maybe_put_metadata_string(metadata, key, value) when is_binary(value),
    do: Map.put(metadata, key, value)

  defp maybe_put_metadata_string(metadata, _key, _value), do: metadata

  defp validate_chain_continuation(entry, %{seq: seq, hash: hash}) do
    cond do
      seq == 0 and entry.seq == 1 and entry.prev_hash == Entry.genesis_hash() ->
        :ok

      entry.seq == seq + 1 and entry.prev_hash == hash ->
        :ok

      true ->
        {:error, :stale_journal}
    end
  end

  defp commit_writes(writes) do
    case Rest.commit(writes) do
      {:ok, {{_, status, _}, _h, _b}} when status in 200..299 ->
        :ok

      {:ok, {{_, 400, _}, _h, body}} ->
        if Rest.failed_precondition?(body),
          do: {:error, :stale_journal},
          else: log_error("commit", body)

      other ->
        log_error("commit", other)
    end
  end

  # --- queries / decoding ------------------------------------------------------

  defp query_entries_ordered do
    query = %{
      "structuredQuery" => %{
        "from" => [%{"collectionId" => @entries}],
        "orderBy" => [%{"field" => %{"fieldPath" => "seq"}, "direction" => "ASCENDING"}]
      }
    }

    case Rest.run_query(query) do
      {:ok, {{_, 200, _}, _h, resp}} ->
        case Rest.decode_json(resp) do
          {:ok, rows} when is_list(rows) -> {:ok, rows}
          _ -> {:error, :bad_query_response}
        end

      {:error, {:service_account_unconfigured, _}} ->
        {:error, :service_account_unconfigured}

      other ->
        log_error("runQuery", other)
    end
  end

  defp decode_rows(rows) do
    Enum.reduce_while(rows, {:ok, []}, fn row, {:ok, acc} ->
      case row do
        %{"document" => %{"fields" => fields}} ->
          case decode_entry(fields) do
            {:ok, entry} -> {:cont, {:ok, acc ++ [entry]}}
            {:error, reason} -> {:halt, {:error, reason}}
          end

        %{"document" => _} ->
          {:halt, {:error, :invalid_entry}}

        _ ->
          {:cont, {:ok, acc}}
      end
    end)
  end

  defp decode_entry(fields) do
    case Rest.str(fields, "postings_json") do
      json when is_binary(json) ->
        Entry.from_jsonl(json)

      _ ->
        {:error, :invalid_entry}
    end
  end

  defp entry_fields(entry) do
    Rest.encode_attrs(%{
      seq: entry.seq,
      prev_hash: entry.prev_hash,
      tx_id: entry.tx_id,
      timestamp: entry.timestamp,
      type: entry.type,
      postings_json: Entry.to_jsonl(entry),
      metadata: entry.metadata,
      hash: entry.hash,
      uid: entry_uid(entry)
    })
  end

  defp head_fields(entry) do
    Rest.encode_attrs(%{
      seq: entry.seq,
      hash: entry.hash,
      tx_id: entry.tx_id,
      updated_at: DateTime.utc_now()
    })
  end

  defp document(collection, id, fields) do
    %{"name" => Rest.document_name(collection, id), "fields" => fields}
  end

  defp patch(collection, id, fields) do
    mask = fields |> Map.keys() |> Enum.map_join("&", &"updateMask.fieldPaths=#{&1}")
    url = "#{Rest.document_url(collection, id)}?#{mask}"
    body = %{"fields" => fields} |> Jason.encode!()

    case Rest.authed_request(:patch, url, body) do
      {:ok, {{_, status, _}, _h, _b}} when status in 200..299 -> :ok
      {:ok, {{_, 404, _}, _h, _b}} -> create_document(collection, id, fields)
      other -> log_error("patch #{collection}/#{id}", other)
    end
  end

  defp create_document(collection, id, fields) do
    url = Rest.document_url(collection, id)
    body = %{"fields" => fields} |> Jason.encode!()

    case Rest.authed_request(:patch, url, body) do
      {:ok, {{_, status, _}, _h, _b}} when status in 200..299 -> :ok
      other -> log_error("create #{collection}/#{id}", other)
    end
  end

  defp entry_uid(entry) do
    Map.get(entry.metadata, :uid) || Map.get(entry.metadata, "uid")
  end

  defp entry_metadata_int(entry, key) do
    Map.get(entry.metadata, key) || Map.get(entry.metadata, Atom.to_string(key))
  end

  defp entry_metadata_string(entry, key) do
    Map.get(entry.metadata, key) || Map.get(entry.metadata, Atom.to_string(key))
  end

  defp merge_subscription_field(map, _key, nil), do: map

  defp merge_subscription_field(map, key, value) when is_integer(value) do
    Map.put(map, key, %{"integerValue" => Integer.to_string(value)})
  end

  defp merge_subscription_field(map, key, value) when is_binary(value) do
    Map.put(map, key, %{"stringValue" => value})
  end

  defp merge_subscription_field(map, key, value) when is_boolean(value) do
    Map.put(map, key, %{"booleanValue" => value})
  end

  defp str_field(map, key) when is_map(map) do
    case Map.get(map, key) do
      %{"stringValue" => value} -> value
      _ -> nil
    end
  end

  defp int_field(map, key) when is_map(map) do
    case Map.get(map, key) do
      %{"integerValue" => value} when is_binary(value) -> String.to_integer(value)
      %{"integerValue" => value} when is_integer(value) -> value
      _ -> nil
    end
  end

  defp bool_field(map, key) when is_map(map) do
    case Map.get(map, key) do
      %{"booleanValue" => value} -> value
      _ -> nil
    end
  end

  defp log_error(op, result) do
    Logger.error("Ledger Firestore #{op} failed: #{inspect(result)}")
    {:error, :firestore_unavailable}
  end
end
