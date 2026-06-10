defmodule AvatarBackend.Marketplace.Store do
  @moduledoc """
  Persistence for centralized per-character marketplace collections.
  """
  alias AvatarBackend.Marketplace.{Auction, CharacterHub}

  @callback upsert_character_hub(CharacterHub.t()) :: :ok | {:error, term()}
  @callback get_character_hub(character_id :: String.t()) :: {:ok, CharacterHub.t()} | :error
  @callback list_character_hubs() :: [CharacterHub.t()]

  @callback create_auction(Auction.t()) :: :ok | {:error, term()}
  @callback get_auction(character_id :: String.t(), auction_id :: String.t()) ::
              {:ok, Auction.t()} | :error
  @callback update_auction(character_id :: String.t(), auction_id :: String.t(), attrs :: map()) ::
              {:ok, Auction.t()} | {:error, term()}
  @callback list_auctions(character_id :: String.t(), opts :: keyword()) :: [Auction.t()]
  @callback list_all_auctions(opts :: keyword()) :: [Auction.t()]
  @callback list_recent_sales(limit :: pos_integer()) :: [Auction.t()]
  @callback find_active_auction_by_collectible(collectible_id :: String.t()) ::
              {:ok, Auction.t()} | :error

  @callback reset() :: :ok

  def impl do
    Application.get_env(:avatar_backend, AvatarBackend.Marketplace, [])
    |> Keyword.get(:store, AvatarBackend.Marketplace.Store.InMemory)
  end
end
