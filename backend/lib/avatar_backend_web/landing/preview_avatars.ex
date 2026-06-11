defmodule AvatarBackendWeb.Landing.PreviewAvatars do
  @moduledoc false

  @display_limit 6
  @per_page 6

  @stock_tabs [
    {"all", "All Collections"},
    {"available", "Available"},
    {"sold_out", "Sold Out"}
  ]

  def stock_tabs, do: @stock_tabs

  def category_tabs(nil), do: [{"all", "All Categories"}]

  def category_tabs(banner) do
    categories =
      banner.characters
      |> Enum.map(& &1.category)
      |> Enum.uniq()
      |> Enum.sort()

    [{"all", "All Categories"} | Enum.map(categories, &category_tab/1)]
  end

  def from_banner(nil), do: []

  def from_banner(banner), do: banner.characters

  def display_limit, do: @display_limit
  def per_page, do: @per_page

  def filter(avatars, stock, category) do
    avatars
    |> filter_stock(stock)
    |> filter_category(category)
  end

  def for_display(avatars) do
    avatars
    |> prioritize_available()
    |> Enum.take(@display_limit)
  end

  def paginate(avatars, page, per_page \\ @per_page) do
    avatars = prioritize_available(avatars)
    total = length(avatars)
    total_pages = max(div(total + per_page - 1, per_page), 1)
    page = page |> max(1) |> min(total_pages)
    offset = (page - 1) * per_page

    %{
      items: Enum.slice(avatars, offset, per_page),
      page: page,
      per_page: per_page,
      total: total,
      total_pages: total_pages
    }
  end

  defp prioritize_available(avatars) do
    {available, sold_out} = Enum.split_with(avatars, &(&1.status == "live"))
    available ++ sold_out
  end

  defp filter_stock(avatars, "available"), do: Enum.filter(avatars, &(&1.status == "live"))
  defp filter_stock(avatars, "sold_out"), do: Enum.filter(avatars, &(&1.status == "sold_out"))
  defp filter_stock(avatars, _), do: avatars

  defp filter_category(avatars, "all"), do: avatars
  defp filter_category(avatars, category), do: Enum.filter(avatars, &(&1.category == category))

  defp category_tab(category_id) do
    {category_id, category_label(category_id)}
  end

  defp category_label(category) when is_binary(category) do
    category
    |> String.replace("_", " ")
    |> String.split()
    |> Enum.map_join(" ", &String.capitalize/1)
  end
end
