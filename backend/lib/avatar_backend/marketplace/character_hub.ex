defmodule AvatarBackend.Marketplace.CharacterHub do
  @moduledoc """
  Centralized marketplace metadata for a base character collection.
  One hub exists per character id (e.g. `cipher_nine`), shared by all users.
  """
  alias AvatarBackend.Gacha.Catalog

  @enforce_keys [:character_id, :name, :category, :active_auctions, :updated_at]

  defstruct [
    :character_id,
    :name,
    :category,
    :active_auctions,
    :total_sold,
    :floor_price,
    :preview_image_url,
    :updated_at
  ]

  @type t :: %__MODULE__{
          character_id: String.t(),
          name: String.t(),
          category: String.t(),
          active_auctions: non_neg_integer(),
          total_sold: non_neg_integer(),
          floor_price: non_neg_integer() | nil,
          preview_image_url: String.t() | nil,
          updated_at: DateTime.t()
        }

  def to_map(%__MODULE__{} = hub) do
    %{
      "characterId" => hub.character_id,
      "name" => hub.name,
      "category" => hub.category,
      "activeAuctions" => hub.active_auctions,
      "totalSold" => hub.total_sold,
      "floorPrice" => hub.floor_price,
      "previewImageUrl" => hub.preview_image_url,
      "updatedAt" => DateTime.to_iso8601(hub.updated_at)
    }
    |> AvatarBackend.Marketplace.Presenter.enrich_hub_map()
  end

  @doc """
  Browse card for a catalog character merged with marketplace hub stats.
  """
  def browse_map(character, hub \\ nil, opts \\ []) do
    floor_price = Keyword.get(opts, :floor_price)
    preview = Keyword.get(opts, :preview_image_url)
    ending_soon_count = Keyword.get(opts, :ending_soon_count, 0)
    portrait = Catalog.portrait_url(character)

    %{
      "characterId" => character.id,
      "name" => character.name,
      "category" => character.category,
      "activeAuctions" => hub_active(hub),
      "totalSold" => hub_sold(hub),
      "floorPrice" => floor_price,
      "endingSoonCount" => ending_soon_count,
      "previewImageUrl" => preview || portrait,
      "portraitUrl" => portrait,
      "hasListings" => hub_active(hub) > 0,
      "updatedAt" =>
        case hub do
          %{updated_at: %DateTime{} = dt} -> DateTime.to_iso8601(dt)
          _ -> nil
        end
    }
    |> AvatarBackend.Marketplace.Presenter.enrich_hub_map()
  end

  defp hub_active(%{active_auctions: count}), do: count
  defp hub_active(_), do: 0

  defp hub_sold(%{total_sold: count}), do: count
  defp hub_sold(_), do: 0
end
