defmodule AvatarBackend.Marketplace.Store.Firestore do
  @moduledoc """
  Firestore-backed marketplace with centralized per-character collections.

  Layout:
  - `marketplace_characters/{characterId}` — shared character hub
  - `marketplace_characters/{characterId}/auctions/{auctionId}` — listings
  """
  @behaviour AvatarBackend.Marketplace.Store

  require Logger

  alias AvatarBackend.Firestore.Rest
  alias AvatarBackend.Marketplace.{Auction, CharacterHub}

  @characters "marketplace_characters"
  @auctions "auctions"

  @impl true
  def upsert_character_hub(%CharacterHub{} = hub) do
    fields = Rest.encode_attrs(%{
      character_id: hub.character_id,
      name: hub.name,
      category: hub.category,
      active_auctions: hub.active_auctions,
      total_sold: hub.total_sold,
      floor_price: hub.floor_price,
      preview_image_url: hub.preview_image_url,
      updated_at: hub.updated_at
    })

    patch(@characters, hub.character_id, fields)
  end

  @impl true
  def get_character_hub(character_id) do
    case get_fields(@characters, character_id) do
      {:ok, fields} -> {:ok, decode_hub(character_id, fields)}
      _ -> :error
    end
  end

  @impl true
  def list_character_hubs do
    query = %{"structuredQuery" => %{"from" => [%{"collectionId" => @characters}]}}

    case run_query(query) do
      {:ok, rows} ->
        Enum.flat_map(rows, fn
          %{"document" => %{"name" => name, "fields" => fields}} ->
            [decode_hub(id_from_name(name), fields)]

          _ ->
            []
        end)

      _ ->
        []
    end
  end

  @impl true
  def create_auction(%Auction{} = auction) do
    case find_active_auction_by_collectible(auction.collectible_id) do
      {:ok, _} ->
        {:error, :already_listed}

      :error ->
        fields = auction_fields(auction)

        write = %{
          "update" => document(@characters, auction.character_id, @auctions, auction.id, fields),
          "currentDocument" => %{"exists" => false}
        }

        case commit([write]) do
          :ok -> :ok
          {:error, :already_exists} -> {:error, :already_listed}
          error -> error
        end
    end
  end

  @impl true
  def get_auction(character_id, auction_id) do
    case get_fields(@characters, character_id, @auctions, auction_id) do
      {:ok, fields} -> {:ok, decode_auction(character_id, auction_id, fields)}
      _ -> :error
    end
  end

  @impl true
  def update_auction(character_id, auction_id, attrs) do
    attrs = Map.put_new(attrs, :updated_at, DateTime.utc_now())
    fields = encode_auction_attrs(attrs)

    with :ok <- patch_nested(@characters, character_id, @auctions, auction_id, fields),
         {:ok, auction} <- get_auction(character_id, auction_id) do
      {:ok, auction}
    end
  end

  @impl true
  def list_auctions(character_id, opts \\ []) do
    query = %{
      "parent" => Rest.document_name(@characters, character_id),
      "structuredQuery" => %{
        "from" => [%{"collectionId" => @auctions}],
        "orderBy" => [%{"field" => %{"fieldPath" => "ends_at"}, "direction" => "ASCENDING"}]
      }
    }

    case run_query(query) do
      {:ok, rows} ->
        rows
        |> Enum.flat_map(fn
          %{"document" => %{"name" => name, "fields" => fields}} ->
            [decode_auction(character_id, id_from_name(name), fields)]

          _ ->
            []
        end)
        |> filter_opts(opts)

      _ ->
        []
    end
  end

  @impl true
  def list_all_auctions(opts \\ []) do
    query = %{
      "structuredQuery" => %{
        "from" => [%{"collectionId" => @auctions, "allDescendants" => true}],
        "orderBy" => [%{"field" => %{"fieldPath" => "ends_at"}, "direction" => "ASCENDING"}]
      }
    }

    case run_query(query) do
      {:ok, rows} ->
        rows
        |> decode_auction_rows()
        |> filter_opts(opts)

      _ ->
        []
    end
  end

  @impl true
  def list_recent_sales(limit \\ 20) do
    query = %{
      "structuredQuery" => %{
        "from" => [%{"collectionId" => @auctions, "allDescendants" => true}],
        "where" => %{
          "fieldFilter" => %{
            "field" => %{"fieldPath" => "status"},
            "op" => "EQUAL",
            "value" => %{"stringValue" => "sold"}
          }
        },
        "orderBy" => [%{"field" => %{"fieldPath" => "sold_at"}, "direction" => "DESCENDING"}],
        "limit" => limit
      }
    }

    case run_query(query) do
      {:ok, rows} -> decode_auction_rows(rows)
      _ -> []
    end
  end

  @impl true
  def find_active_auction_by_collectible(collectible_id) do
    query = %{
      "structuredQuery" => %{
        "from" => [%{"collectionId" => @auctions, "allDescendants" => true}],
        "where" => %{
          "compositeFilter" => %{
            "op" => "AND",
            "filters" => [
              %{
                "fieldFilter" => %{
                  "field" => %{"fieldPath" => "collectible_id"},
                  "op" => "EQUAL",
                  "value" => %{"stringValue" => collectible_id}
                }
              },
              %{
                "fieldFilter" => %{
                  "field" => %{"fieldPath" => "status"},
                  "op" => "EQUAL",
                  "value" => %{"stringValue" => "active"}
                }
              }
            ]
          }
        },
        "limit" => 1
      }
    }

    case run_query(query) do
      {:ok, [%{"document" => %{"name" => name, "fields" => fields}} | _]} ->
        character_id = character_id_from_auction_path(name)
        {:ok, decode_auction(character_id, id_from_name(name), fields)}

      _ ->
        :error
    end
  end

  @impl true
  def reset do
    Logger.warning("Marketplace Firestore reset is disabled")
    :ok
  end

  defp filter_opts(auctions, opts) do
    auctions
    |> maybe_character(Keyword.get(opts, :character_id))
    |> maybe_status(Keyword.get(opts, :status))
    |> maybe_seller(Keyword.get(opts, :seller_uid))
    |> maybe_bidder(Keyword.get(opts, :bidder_uid))
    |> maybe_buyer(Keyword.get(opts, :buyer_uid))
    |> maybe_ending_soon(Keyword.get(opts, :ending_soon, false))
    |> sort_auctions(Keyword.get(opts, :sort, :ending_soon))
  end

  defp decode_auction_rows(rows) do
    Enum.flat_map(rows, fn
      %{"document" => %{"name" => name, "fields" => fields}} ->
        character_id = character_id_from_auction_path(name)
        [decode_auction(character_id, id_from_name(name), fields)]

      _ ->
        []
    end)
  end

  defp maybe_character(auctions, nil), do: auctions
  defp maybe_character(auctions, character_id), do: Enum.filter(auctions, &(&1.character_id == character_id))

  defp maybe_status(auctions, nil), do: auctions
  defp maybe_status(auctions, status), do: Enum.filter(auctions, &(&1.status == status))

  defp maybe_seller(auctions, nil), do: auctions
  defp maybe_seller(auctions, seller_uid), do: Enum.filter(auctions, &(&1.seller_uid == seller_uid))

  defp maybe_bidder(auctions, nil), do: auctions
  defp maybe_bidder(auctions, bidder_uid), do: Enum.filter(auctions, &(&1.highest_bidder_uid == bidder_uid))

  defp maybe_buyer(auctions, nil), do: auctions
  defp maybe_buyer(auctions, buyer_uid), do: Enum.filter(auctions, &(&1.buyer_uid == buyer_uid))

  defp maybe_ending_soon(auctions, false), do: auctions

  defp maybe_ending_soon(auctions, true) do
    threshold = DateTime.add(DateTime.utc_now(), 3600, :second)

    Enum.filter(auctions, fn %Auction{status: :active, ends_at: ends_at} ->
      DateTime.compare(ends_at, DateTime.utc_now()) == :gt and
        DateTime.compare(ends_at, threshold) != :gt
    end)
  end

  defp sort_auctions(auctions, :ending_soon), do: Enum.sort_by(auctions, & &1.ends_at, DateTime)
  defp sort_auctions(auctions, :newest), do: Enum.sort_by(auctions, & &1.created_at, {:desc, DateTime})

  defp sort_auctions(auctions, :price_asc),
    do: Enum.sort_by(auctions, &effective_price/1, :asc)

  defp sort_auctions(auctions, :price_desc),
    do: Enum.sort_by(auctions, &effective_price/1, :desc)

  defp sort_auctions(auctions, _), do: Enum.sort_by(auctions, & &1.ends_at, DateTime)

  defp effective_price(%Auction{current_bid: 0, start_price: start}), do: start
  defp effective_price(%Auction{current_bid: bid}), do: bid

  defp auction_fields(%Auction{} = auction) do
    Rest.encode_attrs(%{
      id: auction.id,
      character_id: auction.character_id,
      variation_id: auction.variation_id,
      collectible_id: auction.collectible_id,
      seller_uid: auction.seller_uid,
      image_url: auction.image_url,
      title: auction.title,
      description: auction.description,
      status: Atom.to_string(auction.status),
      start_price: auction.start_price,
      current_bid: auction.current_bid,
      highest_bidder_uid: auction.highest_bidder_uid,
      bid_count: auction.bid_count,
      starts_at: auction.starts_at,
      ends_at: auction.ends_at,
      sold_at: auction.sold_at,
      buyer_uid: auction.buyer_uid,
      created_at: auction.created_at,
      updated_at: auction.updated_at
    })
  end

  defp encode_auction_attrs(attrs) do
    attrs
    |> Enum.map(fn
      {key, %DateTime{} = value} -> {key, value}
      {key, value} when is_atom(key) and key == :status -> {key, Atom.to_string(value)}
      {key, value} -> {key, value}
    end)
    |> Map.new()
    |> Rest.encode_attrs()
  end

  defp decode_hub(character_id, fields) do
    %CharacterHub{
      character_id: character_id,
      name: Rest.str(fields, "name") || character_id,
      category: Rest.str(fields, "category") || "unknown",
      active_auctions: Rest.int(fields, "active_auctions") || 0,
      total_sold: Rest.int(fields, "total_sold") || 0,
      floor_price: Rest.int(fields, "floor_price"),
      preview_image_url: Rest.str(fields, "preview_image_url"),
      updated_at: ts(fields, "updated_at") || DateTime.utc_now()
    }
  end

  defp decode_auction(character_id, auction_id, fields) do
    %Auction{
      id: Rest.str(fields, "id") || auction_id,
      character_id: Rest.str(fields, "character_id") || character_id,
      variation_id: Rest.str(fields, "variation_id"),
      collectible_id: Rest.str(fields, "collectible_id"),
      seller_uid: Rest.str(fields, "seller_uid"),
      image_url: Rest.str(fields, "image_url"),
      title: Rest.str(fields, "title"),
      description: Rest.str(fields, "description"),
      status: status(fields, "status"),
      start_price: Rest.int(fields, "start_price") || 0,
      current_bid: Rest.int(fields, "current_bid") || 0,
      highest_bidder_uid: Rest.str(fields, "highest_bidder_uid"),
      bid_count: Rest.int(fields, "bid_count") || 0,
      starts_at: ts(fields, "starts_at"),
      ends_at: ts(fields, "ends_at"),
      sold_at: ts(fields, "sold_at"),
      buyer_uid: Rest.str(fields, "buyer_uid"),
      created_at: ts(fields, "created_at"),
      updated_at: ts(fields, "updated_at")
    }
  end

  defp document(root, root_id, collection, id, fields) do
    %{
      "name" => "#{Rest.document_name(root, root_id)}/#{collection}/#{id}",
      "fields" => fields
    }
  end

  defp get_fields(root, root_id, collection \\ nil, id \\ nil) do
    url =
      if collection && id do
        "#{Rest.document_url(root, root_id)}/#{collection}/#{URI.encode(id)}"
      else
        Rest.document_url(root, root_id)
      end

    case Rest.authed_request(:get, url, nil) do
      {:ok, {{_, 200, _}, _h, body}} ->
        case Rest.decode_json(body) do
          {:ok, %{"fields" => fields}} -> {:ok, fields}
          _ -> :error
        end

      _ ->
        :error
    end
  end

  defp patch(collection, id, fields), do: patch_nested(collection, id, nil, nil, fields)

  defp patch_nested(root, root_id, subcollection, sub_id, fields) do
    mask = fields |> Map.keys() |> Enum.map_join("&", &"updateMask.fieldPaths=#{&1}")

    url =
      if subcollection && sub_id do
        "#{Rest.document_url(root, root_id)}/#{subcollection}/#{URI.encode(sub_id)}?#{mask}"
      else
        "#{Rest.document_url(root, root_id)}?#{mask}"
      end

    body = %{"fields" => fields} |> Jason.encode!()

    case Rest.authed_request(:patch, url, body) do
      {:ok, {{_, status, _}, _h, _b}} when status in 200..299 -> :ok
      {:ok, {{_, 404, _}, _h, _b}} -> create_nested(root, root_id, subcollection, sub_id, fields)
      other -> log_error("patch", other)
    end
  end

  defp create_nested(root, root_id, nil, nil, fields) do
    url = Rest.document_url(root, root_id)
    body = %{"fields" => fields} |> Jason.encode!()

    case Rest.authed_request(:patch, url, body) do
      {:ok, {{_, status, _}, _h, _b}} when status in 200..299 -> :ok
      other -> log_error("create", other)
    end
  end

  defp create_nested(root, root_id, subcollection, sub_id, fields) do
    url = "#{Rest.document_url(root, root_id)}/#{subcollection}/#{URI.encode(sub_id)}"
    body = %{"fields" => fields} |> Jason.encode!()

    case Rest.authed_request(:patch, url, body) do
      {:ok, {{_, status, _}, _h, _b}} when status in 200..299 -> :ok
      other -> log_error("create nested", other)
    end
  end

  defp commit(writes) do
    case Rest.commit(writes) do
      {:ok, {{_, status, _}, _h, _b}} when status in 200..299 -> :ok
      {:ok, {{_, 400, _}, _h, body}} -> if Rest.failed_precondition?(body), do: {:error, :already_exists}, else: log_error("commit", body)
      other -> log_error("commit", other)
    end
  end

  defp run_query(query) do
    case Rest.run_query(query) do
      {:ok, {{_, 200, _}, _h, resp}} ->
        case Rest.decode_json(resp) do
          {:ok, rows} when is_list(rows) -> {:ok, rows}
          _ -> {:error, :bad_query_response}
        end

      other ->
        log_error("runQuery", other)
    end
  end

  defp status(fields, key) do
    case Rest.str(fields, key) do
      "active" -> :active
      "sold" -> :sold
      "cancelled" -> :cancelled
      "expired" -> :expired
      _ -> :active
    end
  end

  defp ts(fields, key) do
    case Map.get(fields, key) do
      %{"timestampValue" => value} when is_binary(value) ->
        case DateTime.from_iso8601(value) do
          {:ok, dt, _} -> dt
          _ -> nil
        end

      _ ->
        nil
    end
  end

  defp id_from_name(name), do: name |> String.split("/") |> List.last()

  defp character_id_from_auction_path(name) do
    name
    |> String.split("/")
    |> Enum.at(-3)
  end

  defp log_error(op, result) do
    Logger.error("Marketplace Firestore #{op} failed: #{inspect(result)}")
    {:error, :firestore_unavailable}
  end
end
