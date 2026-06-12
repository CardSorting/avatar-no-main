defmodule AvatarBackendWeb.Marketplace.BrowseRoutes do
  @moduledoc false

  alias AvatarBackendWeb.Pagination

  defdelegate parse_page(param), to: Pagination

  @doc "Builds a browse feed URL (collections, closing soon, or recent sales)."
  def browse_path(opts) do
    live_action = Keyword.fetch!(opts, :live_action)
    feed = Keyword.get(opts, :index_feed, "collections")
    page = Keyword.get(opts, :page, 1)

    {base, params} = base_and_params(live_action, feed, opts)
    encode(base, with_page(params, page))
  end

  @doc "Builds a character hub URL with optional listing filters."
  def character_path(character_id, opts) do
    page = Keyword.get(opts, :page, 1)
    tab = Keyword.get(opts, :tab, :for_sale)
    sort = Keyword.get(opts, :sort, "ending_soon")
    filter = Keyword.get(opts, :filter, "all")

    params =
      []
      |> maybe_param("tab", tab_param(tab))
      |> maybe_param("sort", if(sort != "ending_soon", do: sort, else: nil))
      |> maybe_param("filter", if(filter != "all", do: filter, else: nil))
      |> with_page(page)

    encode("/marketplace/characters/#{character_id}", params)
  end

  defp base_and_params(:ending_soon, _feed, opts) do
    {"/marketplace/ending-soon", sort_params(opts, "ending_soon")}
  end

  defp base_and_params(:recent_sales, _feed, opts) do
    {"/marketplace/recent-sales", sort_params(opts, "newest")}
  end

  defp base_and_params(:index, "soon", opts) do
    {"/marketplace", [{"feed", "soon"} | sort_params(opts, "ending_soon")]}
  end

  defp base_and_params(:index, "sales", opts) do
    {"/marketplace", [{"feed", "sales"} | sort_params(opts, "newest")]}
  end

  defp base_and_params(_live_action, _feed, opts) do
    {"/marketplace", collections_params(opts)}
  end

  defp collections_params(opts) do
    []
    |> maybe_param("world", world_param(Keyword.get(opts, :world)))
    |> maybe_param("category", blank_to_nil(Keyword.get(opts, :category)))
    |> maybe_param("q", blank_to_nil(Keyword.get(opts, :query)))
    |> maybe_param("view", view_param(Keyword.get(opts, :view)))
    |> maybe_param("browse_sort", browse_sort_param(Keyword.get(opts, :browse_sort)))
  end

  defp sort_params(opts, default) do
    case Keyword.get(opts, :sort, default) do
      sort when sort == default -> []
      sort -> [{"sort", sort}]
    end
  end

  defp world_param("all"), do: nil
  defp world_param(nil), do: nil
  defp world_param(""), do: nil
  defp world_param(world), do: world

  defp view_param("all"), do: nil
  defp view_param(nil), do: nil
  defp view_param(view), do: view

  defp browse_sort_param("listings_desc"), do: nil
  defp browse_sort_param(nil), do: nil
  defp browse_sort_param(sort), do: sort

  defp tab_param(:for_sale), do: nil
  defp tab_param(:sold), do: "sold"
  defp tab_param(:about), do: "about"

  defp blank_to_nil(""), do: nil
  defp blank_to_nil(value), do: value

  defp maybe_param(params, _key, nil), do: params
  defp maybe_param(params, _key, ""), do: params
  defp maybe_param(params, key, value), do: [{key, value} | params]

  defp with_page(params, 1), do: params
  defp with_page(params, page), do: [{"page", Integer.to_string(page)} | params]

  defp encode(base, []), do: base
  defp encode(base, params), do: base <> "?" <> URI.encode_query(Enum.reverse(params))
end
