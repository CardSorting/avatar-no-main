defmodule AvatarBackendWeb.Landing.CollectionsRoutes do
  @moduledoc """
  Canonical SEO paths for the collections browse page.

      /collections
      /collections/stock/available
      /collections/stock/sold-out
      /collections/category/undead-legion
      /collections/stock/available/category/undead-legion/page/2

  Default filters (all stock, all categories, page 1) are omitted from the path.
  """
  alias AvatarBackendWeb.Landing.PreviewAvatars

  @doc "Builds the canonical collections path for the given filters."
  def to_path(stock, category, page) do
    segments =
      []
      |> maybe_stock_segments(stock)
      |> maybe_category_segments(category)
      |> maybe_page_segments(page)

    case segments do
      [] -> "/collections"
      _ -> "/collections/" <> Enum.join(segments, "/")
    end
  end

  @doc "Parses a splat path or legacy query params into filter state."
  def parse(params, banner) do
    cond do
      legacy_query?(params) ->
        parse_legacy_query(params, banner)

      path_param?(params) ->
        parse_path(normalize_path(params["path"]), banner)

      true ->
        default_filters()
    end
  end

  @doc "Human-readable page title for the active filters."
  def page_title(stock, category, banner) do
    parts =
      []
      |> maybe_stock_title(stock)
      |> maybe_category_title(category, banner)

    case parts do
      [] -> "All Collections"
      _ -> Enum.join(parts, " · ")
    end
  end

  @doc "Whether the request uses legacy query-string filters that should redirect."
  def legacy_query?(params) do
    params["stock"] != nil or params["category"] != nil or params["page"] != nil
  end

  defp path_param?(params) do
    case params["path"] do
      path when is_binary(path) and path != "" -> true
      path when is_list(path) and path != [] -> true
      _ -> false
    end
  end

  defp normalize_path(path) when is_list(path), do: Enum.join(path, "/")
  defp normalize_path(path) when is_binary(path), do: path
  defp normalize_path(_), do: ""

  defp parse_legacy_query(params, banner) do
    %{
      stock: valid_stock(params["stock"], default: "all"),
      category: valid_category(params["category"], banner, default: "all"),
      page: parse_page(params["page"])
    }
  end

  defp parse_path(nil, _banner), do: default_filters()
  defp parse_path("", _banner), do: default_filters()

  defp parse_path(path, banner) when is_binary(path) do
    path
    |> String.split("/", trim: true)
    |> parse_segments(default_filters(), banner)
  end

  defp parse_segments([], acc, _banner), do: acc

  defp parse_segments(["page", page | rest], acc, banner) do
    parse_segments(rest, %{acc | page: parse_page(page)}, banner)
  end

  defp parse_segments(["stock", stock | rest], acc, banner) do
    parse_segments(rest, %{acc | stock: valid_stock_slug(stock)}, banner)
  end

  defp parse_segments(["category", slug | rest], acc, banner) do
    parse_segments(rest, %{acc | category: category_from_slug(slug, banner)}, banner)
  end

  defp parse_segments(_unknown, acc, _banner), do: acc

  defp default_filters do
    %{stock: "all", category: "all", page: 1}
  end

  defp maybe_stock_segments(segments, "all"), do: segments
  defp maybe_stock_segments(segments, stock), do: segments ++ ["stock", stock_slug(stock)]

  defp maybe_category_segments(segments, "all"), do: segments

  defp maybe_category_segments(segments, category),
    do: segments ++ ["category", category_slug(category)]

  defp maybe_page_segments(segments, 1), do: segments
  defp maybe_page_segments(segments, page), do: segments ++ ["page", Integer.to_string(page)]

  defp stock_slug("available"), do: "available"
  defp stock_slug("sold_out"), do: "sold-out"
  defp stock_slug(_), do: "available"

  defp valid_stock_slug("available"), do: "available"
  defp valid_stock_slug("sold-out"), do: "sold_out"
  defp valid_stock_slug(_), do: "all"

  defp valid_stock(nil, opts), do: Keyword.get(opts, :default, "all")
  defp valid_stock(stock, _opts) when stock in ["all", "available", "sold_out"], do: stock
  defp valid_stock(_stock, opts), do: Keyword.get(opts, :default, "all")

  defp valid_category(nil, _banner, opts), do: Keyword.get(opts, :default, "all")

  defp valid_category(category, banner, opts) do
    if category in category_ids(banner), do: category, else: Keyword.get(opts, :default, "all")
  end

  defp category_from_slug(slug, banner) do
    banner
    |> category_ids()
    |> Enum.find(fn id -> category_slug(id) == slug end)
    |> case do
      nil -> "all"
      id -> id
    end
  end

  defp category_ids(nil), do: ["all"]

  defp category_ids(banner) do
    banner
    |> PreviewAvatars.category_tabs()
    |> Enum.map(fn {id, _} -> id end)
  end

  defp category_slug(category) when is_binary(category) do
    category |> String.replace("_", "-") |> String.downcase()
  end

  defp parse_page(nil), do: 1

  defp parse_page(page) when is_binary(page) do
    case Integer.parse(page) do
      {num, _} when num > 0 -> num
      _ -> 1
    end
  end

  defp parse_page(page) when is_integer(page) and page > 0, do: page
  defp parse_page(_), do: 1

  defp maybe_stock_title(parts, "available"), do: parts ++ ["Available Collections"]
  defp maybe_stock_title(parts, "sold_out"), do: parts ++ ["Sold Out Collections"]
  defp maybe_stock_title(parts, _), do: parts

  defp maybe_category_title(parts, "all", _banner), do: parts

  defp maybe_category_title(parts, category, banner) do
    label =
      banner
      |> PreviewAvatars.category_tabs()
      |> Enum.find_value(fn {id, name} -> if id == category, do: name end)

    if label, do: parts ++ [label], else: parts
  end
end
