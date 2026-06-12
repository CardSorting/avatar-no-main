defmodule AvatarBackendWeb.Pagination do
  @moduledoc """
  Windowed page-number generation and in-memory pagination for crawlable UIs.

  Uses the sibling/boundary model common to MUI, Ant Design, and Bootstrap.
  """

  @default_sibling_count 1
  @default_boundary_count 1

  @per_page_collections 6
  @per_page_grid 12
  @first_last_threshold 7

  @type item ::
          {:page, pos_integer()}
          | {:gap, pos_integer(), pos_integer()}

  def per_page(:collections), do: @per_page_collections
  def per_page(:grid), do: @per_page_grid

  @doc "Whether to show first/last jump controls (MUI `showFirstButton` / Gov.uk pattern)."
  @spec show_first_last?(pos_integer()) :: boolean()
  def show_first_last?(total_pages), do: total_pages > @first_last_threshold

  @doc """
  Strictly parses a page param.

  Returns `{:ok, page}` for valid values, `:invalid` for malformed input.
  """
  @spec parse_page_request(term()) :: {:ok, pos_integer()} | :invalid
  def parse_page_request(nil), do: {:ok, 1}

  def parse_page_request(page) when is_binary(page) do
    case Integer.parse(page) do
      {num, ""} when num > 0 -> {:ok, num}
      _ -> :invalid
    end
  end

  def parse_page_request(page) when is_integer(page) and page > 0, do: {:ok, page}
  def parse_page_request(_), do: :invalid

  @doc "Parses a page query param, defaulting to 1."
  @spec parse_page(term()) :: pos_integer()
  def parse_page(param) do
    case parse_page_request(param) do
      {:ok, page} -> page
      :invalid -> 1
    end
  end

  @doc "True when `?page=1` should redirect to the canonical first-page URL."
  @spec redundant_first_page_param?(term(), pos_integer()) :: boolean()
  def redundant_first_page_param?(raw, 1) when raw in [1, "1"], do: true
  def redundant_first_page_param?(_, _), do: false

  @spec page_items(pos_integer(), pos_integer(), keyword()) :: [item()]
  def page_items(current, total, opts \\ [])

  def page_items(_current, total, _opts) when total <= 0, do: []
  def page_items(_current, 1, _opts), do: [{:page, 1}]

  def page_items(current, total, opts) do
    siblings = Keyword.get(opts, :sibling_count, @default_sibling_count)
    boundaries = Keyword.get(opts, :boundary_count, @default_boundary_count)
    current = clamp(current, 1, total)
    max_without_gaps = siblings * 2 + boundaries * 2 + 3

    if total <= max_without_gaps do
      Enum.map(1..total, &{:page, &1})
    else
      pages =
        []
        |> add_inclusive_range(1, min(boundaries, total))
        |> add_inclusive_range(max(current - siblings, 1), min(current + siblings, total))
        |> add_inclusive_range(max(total - boundaries + 1, 1), total)
        |> Enum.uniq()
        |> Enum.sort()

      pages_to_items(pages)
    end
  end

  @spec page_numbers([item()]) :: [pos_integer()]
  def page_numbers(items) do
    Enum.flat_map(items, fn
      {:page, n} -> [n]
      {:gap, _, _} -> []
    end)
  end

  @spec needs_redirect?(pos_integer(), map()) :: boolean()
  def needs_redirect?(requested_page, %{page: actual_page}) do
    requested_page != actual_page
  end

  @spec paginate(list(), pos_integer(), pos_integer()) :: map()
  def paginate(items, page, per_page) do
    total = length(items)
    total_pages = max(div(total + per_page - 1, per_page), 1)
    page = page |> max(1) |> min(total_pages)
    offset = (page - 1) * per_page

    %{
      items: Enum.slice(items, offset, per_page),
      page: page,
      per_page: per_page,
      total: total,
      total_pages: total_pages
    }
  end

  @spec summary(map(), String.t()) :: String.t()
  def summary(%{total: 0}, noun), do: "No #{noun}"

  def summary(%{total: total, page: page, per_page: per_page, total_pages: total_pages}, noun) do
    from = (page - 1) * per_page + 1
    to = min(page * per_page, total)
    "Showing #{from}–#{to} of #{total} #{noun} · Page #{page} of #{total_pages}"
  end

  defp clamp(value, min_v, max_v), do: value |> max(min_v) |> min(max_v)

  defp add_inclusive_range(list, from, to) when from > to, do: list
  defp add_inclusive_range(list, from, to), do: list ++ Enum.to_list(from..to)

  defp pages_to_items([]), do: []

  defp pages_to_items([first | rest]) do
    Enum.reduce(rest, [{:page, first}], fn page, acc ->
      {:page, prev} = List.last(acc)

      cond do
        page == prev + 1 ->
          acc ++ [{:page, page}]

        page == prev + 2 ->
          acc ++ [{:page, prev + 1}, {:page, page}]

        page > prev + 1 ->
          acc ++ [{:gap, prev + 1, page - 1}, {:page, page}]
      end
    end)
  end
end
