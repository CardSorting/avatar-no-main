defmodule AvatarBackendWeb.MarketplaceController do
  use Phoenix.Controller, formats: [:json]

  alias AvatarBackend.Marketplace

  @doc "GET /api/marketplace/openapi — OpenAPI 3.1 document for marketplace endpoints."
  def openapi(conn, _params) do
    conn
    |> put_resp_content_type("application/vnd.oai.openapi+json")
    |> json(marketplace_openapi_document())
  end

  def overview(conn, _params) do
    {:ok, payload} = Marketplace.overview()
    json(conn, payload)
  end

  def browse(conn, params) do
    case Marketplace.browse_characters(category: params["category"]) do
      {:ok, characters} -> json(conn, %{"characters" => characters})
      {:error, _} -> error(conn, 503, "Marketplace unavailable")
    end
  end

  def discover(conn, params) do
    opts = discover_opts(params)
    {:ok, auctions} = Marketplace.discover_auctions(opts)
    json(conn, %{"auctions" => auctions})
  end

  def recent_sales(conn, params) do
    limit = parse_limit(params["limit"], 12)
    {:ok, sales} = Marketplace.recent_sales(limit)
    json(conn, %{"sales" => sales})
  end

  def index_characters(conn, _params) do
    hubs = Marketplace.list_characters()
    json(conn, %{"characters" => Enum.map(hubs, &AvatarBackend.Marketplace.CharacterHub.to_map/1)})
  end

  def show_character(conn, %{"character_id" => character_id}) do
    case Marketplace.get_character_marketplace(character_id) do
      {:ok, payload} -> json(conn, payload)
      {:error, :character_not_found} -> error(conn, 404, "Character not found")
      {:error, _} -> error(conn, 503, "Marketplace unavailable")
    end
  end

  def price_history(conn, %{"character_id" => character_id} = params) do
    limit = parse_limit(params["limit"], 30)

    {:ok, history} = Marketplace.character_price_history(character_id, limit)
    json(conn, %{"characterId" => character_id, "history" => history})
  end

  def index_auctions(conn, %{"character_id" => character_id} = params) do
    opts =
      []
      |> maybe_status(params["status"])
      |> maybe_seller(params["sellerUid"])
      |> maybe_sort(params["sort"])

    {:ok, auctions} = Marketplace.list_auctions(character_id, opts)
    json(conn, %{"characterId" => character_id, "auctions" => auctions})
  end

  def show_listing(conn, %{"character_id" => character_id, "auction_id" => auction_id}) do
    case Marketplace.get_listing(character_id, auction_id) do
      {:ok, payload} -> json(conn, payload)
      {:error, :not_found} -> error(conn, 404, "Listing not found")
      {:error, :character_not_found} -> error(conn, 404, "Character not found")
      {:error, _} -> error(conn, 503, "Marketplace unavailable")
    end
  end

  def my_auctions(conn, _params) do
    uid = conn.assigns.user_id
    {:ok, auctions} = Marketplace.list_seller_auctions(uid)
    json(conn, %{"auctions" => auctions})
  end

  def my_bids(conn, _params) do
    uid = conn.assigns.user_id
    {:ok, auctions} = Marketplace.list_bidder_auctions(uid)
    json(conn, %{"auctions" => auctions})
  end

  def my_saved(conn, _params) do
    uid = conn.assigns.user_id
    {:ok, listings} = Marketplace.list_saved_auctions(uid)
    json(conn, %{"listings" => listings})
  end

  def toggle_saved(conn, %{"character_id" => character_id, "auction_id" => auction_id}) do
    uid = conn.assigns.user_id

    case Marketplace.toggle_saved_listing(uid, character_id, auction_id) do
      {:ok, saved?} -> json(conn, %{"saved" => saved?})
      {:error, reason} -> render_error(conn, reason)
    end
  end

  def sellable(conn, _params) do
    uid = conn.assigns.user_id
    {:ok, items} = Marketplace.list_sellable_collectibles(uid)
    json(conn, %{"items" => items})
  end

  def collection(conn, _params) do
    uid = conn.assigns.user_id
    {:ok, items} = Marketplace.list_collection(uid)
    {:ok, summary} = Marketplace.collection_summary(uid)
    json(conn, %{"items" => items, "summary" => summary})
  end

  def my_sales(conn, params) do
    uid = conn.assigns.user_id
    limit = parse_limit(params["limit"], 20)
    {:ok, sales} = Marketplace.list_seller_sales(uid, limit)
    json(conn, %{"sales" => sales})
  end

  def my_purchases(conn, params) do
    uid = conn.assigns.user_id
    limit = parse_limit(params["limit"], 20)
    {:ok, purchases} = Marketplace.list_buyer_purchases(uid, limit)
    json(conn, %{"purchases" => purchases})
  end

  def create_auction(conn, params) do
    uid = conn.assigns.user_id

    case Marketplace.create_auction(uid, params) do
      {:ok, auction} -> conn |> put_status(:created) |> json(auction)
      {:error, reason} -> render_error(conn, reason)
    end
  end

  def place_bid(conn, %{"character_id" => character_id, "auction_id" => auction_id} = params) do
    uid = conn.assigns.user_id

    with {:ok, amount} <- parse_positive_int(params["amount"]) do
      case Marketplace.place_bid(uid, character_id, auction_id, amount) do
        {:ok, auction} -> json(conn, auction)
        {:error, reason} -> render_error(conn, reason)
      end
    else
      :error -> error(conn, 400, "Bid amount must be a positive integer")
    end
  end

  def cancel_auction(conn, %{"character_id" => character_id, "auction_id" => auction_id}) do
    uid = conn.assigns.user_id

    case Marketplace.cancel_auction(uid, character_id, auction_id) do
      {:ok, auction} -> json(conn, auction)
      {:error, reason} -> render_error(conn, reason)
    end
  end

  def settle_auction(conn, %{"character_id" => character_id, "auction_id" => auction_id}) do
    case Marketplace.settle_auction(character_id, auction_id) do
      {:ok, auction} -> json(conn, auction)
      {:error, reason} -> render_error(conn, reason)
    end
  end

  defp discover_opts(params) do
    []
    |> maybe_status(params["status"] || "active")
    |> maybe_sort(params["sort"])
    |> maybe_ending_soon(params["endingSoon"])
  end

  defp maybe_status(opts, nil), do: opts
  defp maybe_status(opts, ""), do: opts

  defp maybe_status(opts, status) when is_binary(status) do
    case String.to_existing_atom(status) do
      atom when atom in [:active, :sold, :cancelled, :expired] -> Keyword.put(opts, :status, atom)
      _ -> opts
    end
  rescue
    ArgumentError -> opts
  end

  defp maybe_sort(opts, nil), do: opts
  defp maybe_sort(opts, ""), do: opts
  defp maybe_sort(opts, sort), do: Keyword.put(opts, :sort, sort)

  defp maybe_ending_soon(opts, value) when value in ["true", "1", true],
    do: Keyword.put(opts, :ending_soon, true)

  defp maybe_ending_soon(opts, _), do: opts

  defp maybe_seller(opts, nil), do: opts
  defp maybe_seller(opts, ""), do: opts
  defp maybe_seller(opts, seller_uid), do: Keyword.put(opts, :seller_uid, seller_uid)

  defp parse_limit(nil, default), do: default

  defp parse_limit(value, default) when is_binary(value) do
    case Integer.parse(value) do
      {parsed, ""} when parsed > 0 and parsed <= 50 -> parsed
      _ -> default
    end
  end

  defp parse_positive_int(value) when is_integer(value) and value > 0, do: {:ok, value}

  defp parse_positive_int(value) when is_binary(value) do
    case Integer.parse(value) do
      {parsed, ""} when parsed > 0 -> {:ok, parsed}
      _ -> :error
    end
  end

  defp parse_positive_int(_), do: :error

  defp render_error(conn, reason) do
    case reason do
      :not_found -> error(conn, 404, "Auction not found")
      :forbidden -> error(conn, 403, "Forbidden")
      :not_owner -> error(conn, 403, "You do not own this collectible")
      :collectible_not_found -> error(conn, 404, "Collectible not found")
      :collectible_not_collected -> error(conn, 409, "Collectible is not ready for sale")
      :missing_avatar_image -> error(conn, 409, "Collectible has no generated image")
      :already_listed -> error(conn, 409, "This avatar is already listed")
      :auction_not_active -> error(conn, 409, "Auction is not active")
      :auction_still_active -> error(conn, 409, "Auction has not ended yet")
      :auction_has_bids -> error(conn, 409, "Cannot cancel an auction with bids")
      :cannot_bid_on_own_auction -> error(conn, 409, "Cannot bid on your own auction")
      :bid_too_low -> error(conn, 400, "Bid is below the minimum")
      :insufficient_credits -> error(conn, 402, "Insufficient credits")
      :rate_limited -> error(conn, 429, "Too many bids. Please wait and try again.")
      :invalid_start_price -> error(conn, 400, "Invalid start price")
      :missing_collectible_id -> error(conn, 400, "collectibleId is required")
      _ -> error(conn, 503, "Marketplace operation failed")
    end
  end

  defp error(conn, status, message) do
    conn |> put_status(status) |> json(%{"error" => message})
  end

  defp marketplace_openapi_document do
    openapi_path = Application.app_dir(:avatar_backend, "priv/schemas/marketplace-api.openapi.json")

    case File.read(openapi_path) do
      {:ok, body} -> Jason.decode!(body)
      {:error, reason} -> raise "marketplace OpenAPI schema missing: #{inspect(reason)}"
    end
  end
end
