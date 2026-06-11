defmodule AvatarBackend.Marketplace.PriceHistory do
  @moduledoc """
  Persisted per-character sale snapshots for floor-over-time history.

  Appends a row when an auction settles with a winning bid. Survives dev store
  resets so integrators can chart price trends beyond the live recent-sales feed.
  """
  use GenServer

  alias AvatarBackend.Marketplace.Presenter

  @call_timeout 5_000

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc "Records a completed sale and the collection floor after settlement."
  def record_sale(attrs) when is_map(attrs) do
    GenServer.call(__MODULE__, {:record_sale, attrs}, @call_timeout)
  end

  @doc "Returns sale snapshots for a character, newest first."
  def list_for_character(character_id, limit \\ 30)
      when is_binary(character_id) and is_integer(limit) and limit > 0 do
    GenServer.call(__MODULE__, {:list_for_character, character_id, limit}, @call_timeout)
  end

  @doc "Clears persisted history (tests)."
  def reset do
    GenServer.call(__MODULE__, :reset, @call_timeout)
  end

  @impl true
  def init(_opts) do
    {:ok, load_persisted(%{entries: []})}
  end

  @impl true
  def handle_call({:record_sale, attrs}, _from, state) do
    entry = normalize_entry(attrs)
    state = %{state | entries: [entry | state.entries]} |> persist()
    {:reply, :ok, state}
  end

  @impl true
  def handle_call({:list_for_character, character_id, limit}, _from, state) do
    entries =
      state.entries
      |> Enum.filter(&(&1.character_id == character_id))
      |> Enum.sort_by(& &1.sold_at, {:desc, DateTime})
      |> Enum.take(limit)
      |> Enum.map(&present/1)

    {:reply, entries, state}
  end

  @impl true
  def handle_call(:reset, _from, _state) do
    File.rm(persistence_path())
    {:reply, :ok, %{entries: []}}
  end

  defp normalize_entry(attrs) do
    sold_at =
      case Map.get(attrs, :sold_at) do
        %DateTime{} = dt ->
          dt

        iso when is_binary(iso) ->
          case DateTime.from_iso8601(iso) do
            {:ok, dt, _} -> dt
            _ -> DateTime.utc_now()
          end

        _ ->
          DateTime.utc_now()
      end

    %{
      character_id: Map.fetch!(attrs, :character_id),
      auction_id: Map.fetch!(attrs, :auction_id),
      sale_price: Map.fetch!(attrs, :sale_price),
      floor_price: Map.get(attrs, :floor_price),
      title: Map.get(attrs, :title),
      sold_at: sold_at
    }
  end

  defp present(entry) do
    %{
      "characterId" => entry.character_id,
      "auctionId" => entry.auction_id,
      "salePrice" => entry.sale_price,
      "salePriceLabel" => Presenter.format_credits(entry.sale_price),
      "floorPrice" => entry.floor_price,
      "floorPriceLabel" => Presenter.floor_price_label(entry.floor_price),
      "title" => entry.title,
      "soldAt" => DateTime.to_iso8601(entry.sold_at),
      "soldAtLabel" => Presenter.sold_at_label(DateTime.to_iso8601(entry.sold_at))
    }
  end

  defp persistence_path do
    Application.get_env(:avatar_backend, :marketplace_price_history_path) ||
      Path.join(data_dir(), "price_history.json")
  end

  defp data_dir do
    Application.get_env(:avatar_backend, :gacha_data_dir) ||
      Path.expand("tmp/gacha", Application.app_dir(:avatar_backend, ".."))
  end

  defp persist(state) do
    path = persistence_path()
    File.mkdir_p!(Path.dirname(path))

    payload =
      %{
        "entries" =>
          Enum.map(state.entries, fn entry ->
            %{
              "characterId" => entry.character_id,
              "auctionId" => entry.auction_id,
              "salePrice" => entry.sale_price,
              "floorPrice" => entry.floor_price,
              "title" => entry.title,
              "soldAt" => DateTime.to_iso8601(entry.sold_at)
            }
          end)
      }

    File.write!(path, Jason.encode!(payload, pretty: true))
    state
  end

  defp load_persisted(state) do
    path = persistence_path()

    if File.exists?(path) do
      case File.read(path) do
        {:ok, body} ->
          case Jason.decode(body) do
            {:ok, %{"entries" => entries}} when is_list(entries) ->
              %{state | entries: Enum.map(entries, &decode_entry/1)}

            _ ->
              state
          end

        _ ->
          state
      end
    else
      state
    end
  end

  defp parse_sold_at(iso) when is_binary(iso) do
    case DateTime.from_iso8601(iso) do
      {:ok, dt, _} -> dt
      _ -> DateTime.utc_now()
    end
  end

  defp parse_sold_at(_), do: DateTime.utc_now()

  defp decode_entry(json) do
    %{
      character_id: json["characterId"],
      auction_id: json["auctionId"],
      sale_price: json["salePrice"],
      floor_price: json["floorPrice"],
      title: json["title"],
      sold_at: parse_sold_at(json["soldAt"])
    }
  end
end
