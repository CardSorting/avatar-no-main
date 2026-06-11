defmodule AvatarBackend.Marketplace.Store.InMemory do
  @moduledoc """
  In-memory marketplace store for development and tests.
  """
  @behaviour AvatarBackend.Marketplace.Store

  use GenServer

  alias AvatarBackend.Marketplace.{Auction, CharacterHub}

  def start_link(_opts), do: GenServer.start_link(__MODULE__, %{}, name: __MODULE__)

  @impl true
  def upsert_character_hub(%CharacterHub{} = hub),
    do: GenServer.call(__MODULE__, {:upsert_character_hub, hub})

  @impl true
  def get_character_hub(character_id),
    do: GenServer.call(__MODULE__, {:get_character_hub, character_id})

  @impl true
  def list_character_hubs, do: GenServer.call(__MODULE__, :list_character_hubs)

  @impl true
  def create_auction(%Auction{} = auction),
    do: GenServer.call(__MODULE__, {:create_auction, auction})

  @impl true
  def get_auction(character_id, auction_id),
    do: GenServer.call(__MODULE__, {:get_auction, character_id, auction_id})

  @impl true
  def update_auction(character_id, auction_id, attrs),
    do: GenServer.call(__MODULE__, {:update_auction, character_id, auction_id, attrs})

  @impl true
  def list_auctions(character_id, opts \\ []),
    do: GenServer.call(__MODULE__, {:list_auctions, character_id, opts})

  @impl true
  def list_all_auctions(opts \\ []),
    do: GenServer.call(__MODULE__, {:list_all_auctions, opts})

  @impl true
  def list_recent_sales(limit \\ 20),
    do: GenServer.call(__MODULE__, {:list_recent_sales, limit})

  @impl true
  def find_active_auction_by_collectible(collectible_id),
    do: GenServer.call(__MODULE__, {:find_active_auction_by_collectible, collectible_id})

  @impl true
  def reset, do: GenServer.call(__MODULE__, :reset)

  @impl true
  def init(_), do: {:ok, %{hubs: %{}, auctions: %{}, by_collectible: %{}}}

  @impl true

  def handle_call({:upsert_character_hub, hub}, _from, state) do
    {:reply, :ok, put_in(state, [:hubs, hub.character_id], hub)}
  end

  def handle_call({:get_character_hub, character_id}, _from, state) do
    {:reply, fetch(state.hubs, character_id), state}
  end

  def handle_call(:list_character_hubs, _from, state) do
    {:reply, state.hubs |> Map.values() |> Enum.sort_by(& &1.name), state}
  end

  def handle_call({:create_auction, auction}, _from, state) do
    cond do
      Map.has_key?(state.by_collectible, auction.collectible_id) ->
        {:reply, {:error, :already_listed}, state}

      true ->
        key = auction_key(auction.character_id, auction.id)

        state =
          state
          |> put_in([:auctions, key], auction)
          |> put_in([:by_collectible, auction.collectible_id], key)

        {:reply, :ok, state}
    end
  end

  def handle_call({:get_auction, character_id, auction_id}, _from, state) do
    {:reply, fetch(state.auctions, auction_key(character_id, auction_id)), state}
  end

  def handle_call({:update_auction, character_id, auction_id, attrs}, _from, state) do
    key = auction_key(character_id, auction_id)

    case Map.fetch(state.auctions, key) do
      {:ok, auction} ->
        updated =
          auction
          |> struct(Map.take(attrs, struct_keys()))
          |> Map.put(:updated_at, DateTime.utc_now())

        state =
          state
          |> put_in([:auctions, key], updated)
          |> maybe_update_collectible_index(updated)

        {:reply, {:ok, updated}, state}

      :error ->
        {:reply, {:error, :not_found}, state}
    end
  end

  def handle_call({:list_auctions, character_id, opts}, _from, state) do
    {:reply, filter_and_sort_auctions(state.auctions, character_id, opts), state}
  end

  def handle_call({:list_all_auctions, opts}, _from, state) do
    {:reply, filter_and_sort_auctions(state.auctions, nil, opts), state}
  end

  def handle_call({:list_recent_sales, limit}, _from, state) do
    sales =
      state.auctions
      |> Map.values()
      |> Enum.filter(&(&1.status == :sold))
      |> Enum.sort_by(& &1.sold_at, {:desc, DateTime})
      |> Enum.take(limit)

    {:reply, sales, state}
  end

  def handle_call({:find_active_auction_by_collectible, collectible_id}, _from, state) do
    reply =
      case Map.get(state.by_collectible, collectible_id) do
        nil ->
          :error

        key ->
          case Map.get(state.auctions, key) do
            %Auction{status: :active} = auction -> {:ok, auction}
            _ -> :error
          end
      end

    {:reply, reply, state}
  end

  def handle_call(:reset, _from, _state) do
    {:reply, :ok, %{hubs: %{}, auctions: %{}, by_collectible: %{}}}
  end

  defp auction_key(character_id, auction_id), do: {character_id, auction_id}

  defp fetch(map, key) do
    case Map.fetch(map, key) do
      {:ok, value} -> {:ok, value}
      :error -> :error
    end
  end

  defp filter_and_sort_auctions(auctions_map, character_id, opts) do
    status = Keyword.get(opts, :status)
    seller_uid = Keyword.get(opts, :seller_uid)
    bidder_uid = Keyword.get(opts, :bidder_uid)
    buyer_uid = Keyword.get(opts, :buyer_uid)
    ending_soon = Keyword.get(opts, :ending_soon, false)
    sort = Keyword.get(opts, :sort, :ending_soon)

    auctions_map
    |> Map.values()
    |> maybe_filter_character(character_id)
    |> maybe_filter_status(status)
    |> maybe_filter_seller(seller_uid)
    |> maybe_filter_bidder(bidder_uid)
    |> maybe_filter_buyer(buyer_uid)
    |> maybe_filter_ending_soon(ending_soon)
    |> sort_auctions(sort)
  end

  defp maybe_filter_character(auctions, nil), do: auctions
  defp maybe_filter_character(auctions, character_id), do: Enum.filter(auctions, &(&1.character_id == character_id))

  defp maybe_filter_status(auctions, nil), do: auctions

  defp maybe_filter_status(auctions, status) when is_atom(status) do
    Enum.filter(auctions, &(&1.status == status))
  end

  defp maybe_filter_seller(auctions, nil), do: auctions
  defp maybe_filter_seller(auctions, seller_uid), do: Enum.filter(auctions, &(&1.seller_uid == seller_uid))

  defp maybe_filter_bidder(auctions, nil), do: auctions

  defp maybe_filter_bidder(auctions, bidder_uid),
    do: Enum.filter(auctions, &(&1.highest_bidder_uid == bidder_uid))

  defp maybe_filter_buyer(auctions, nil), do: auctions

  defp maybe_filter_buyer(auctions, buyer_uid),
    do: Enum.filter(auctions, &(&1.buyer_uid == buyer_uid))

  defp maybe_filter_ending_soon(auctions, false), do: auctions

  defp maybe_filter_ending_soon(auctions, true) do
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

  defp maybe_update_collectible_index(state, %Auction{status: :active, collectible_id: collectible_id} = auction) do
    put_in(state, [:by_collectible, collectible_id], auction_key(auction.character_id, auction.id))
  end

  defp maybe_update_collectible_index(state, %Auction{collectible_id: collectible_id}) do
    %{state | by_collectible: Map.delete(state.by_collectible, collectible_id)}
  end

  defp struct_keys do
    Auction.__struct__()
    |> Map.keys()
    |> Enum.reject(&(&1 == :__struct__))
  end
end
