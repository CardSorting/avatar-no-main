defmodule AvatarBackendWeb.PaginationComponents do
  @moduledoc false
  use Phoenix.Component

  alias AvatarBackendWeb.Pagination

  attr :pagination, :map, required: true
  attr :noun, :string, required: true
  attr :summary_class, :string, default: "pagination-results-meta"
  attr :summary_id, :string, default: nil

  def pagination_summary(assigns) do
    ~H"""
    <p
      :if={@pagination && @pagination.total > 0}
      id={@summary_id}
      class={@summary_class}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {Pagination.summary(@pagination, @noun)}
    </p>
    """
  end

  attr :page, :integer, required: true
  attr :total_pages, :integer, required: true
  attr :page_path, :any, required: true
  attr :id, :string, default: nil
  attr :class, :string, default: "pagination-nav"
  attr :aria_label, :string, default: "Pagination"
  attr :labelledby, :string, default: nil
  attr :sibling_count, :integer, default: 1
  attr :boundary_count, :integer, default: 1
  attr :show_first_last, :boolean, default: nil

  def pagination_nav(assigns) do
    assigns =
      assigns
      |> assign_new(:show_first_last, fn -> Pagination.show_first_last?(assigns.total_pages) end)
      |> assign(
        :items,
        Pagination.page_items(
          assigns.page,
          assigns.total_pages,
          sibling_count: assigns.sibling_count,
          boundary_count: assigns.boundary_count
        )
      )

    ~H"""
    <nav
      :if={@total_pages > 1}
      id={@id}
      class={@class}
      aria-label={if(@labelledby, do: nil, else: @aria_label)}
      aria-labelledby={@labelledby}
    >
      <ul class="pagination-list">
        <li :if={@show_first_last} class="pagination-item pagination-item--edge">
          <%= if @page > 1 do %>
            <a href={@page_path.(1)} class="pagination-btn" aria-label="First page">
              « First
            </a>
          <% else %>
            <span class="pagination-btn is-disabled" aria-disabled="true" aria-label="First page (unavailable)">
              « First
            </span>
          <% end %>
        </li>

        <li class="pagination-item pagination-item--control">
          <%= if @page > 1 do %>
            <a
              href={@page_path.(@page - 1)}
              class="pagination-btn"
              aria-label={"Go to page #{@page - 1}"}
              rel="prev"
            >
              ← Previous
            </a>
          <% else %>
            <span class="pagination-btn is-disabled" aria-disabled="true" aria-label="Previous page (unavailable)">
              ← Previous
            </span>
          <% end %>
        </li>

        <li class="pagination-item pagination-item--compact">
          <span class="pagination-compact" aria-label={"Page #{@page} of #{@total_pages}"}>
            {@page} / {@total_pages}
          </span>
        </li>

        <%= for item <- @items do %>
          <%= case item do %>
            <% {:gap, from, to} -> %>
              <li class="pagination-item pagination-item--gap">
                <span class="pagination-ellipsis" aria-hidden="true">…</span>
                <span class="pagination-sr-only">Pages {from} through {to}</span>
              </li>
            <% {:page, num} -> %>
              <li class={["pagination-item", "pagination-item--page", num == @page && "is-active"]}>
                <%= if num == @page do %>
                  <span class="pagination-num active" aria-current="page" aria-label={"Page #{num}"}>
                    {num}
                  </span>
                <% else %>
                  <a href={@page_path.(num)} class="pagination-num" aria-label={"Go to page #{num}"}>
                    {num}
                  </a>
                <% end %>
              </li>
          <% end %>
        <% end %>

        <li class="pagination-item pagination-item--control">
          <%= if @page < @total_pages do %>
            <a
              href={@page_path.(@page + 1)}
              class="pagination-btn"
              aria-label={"Go to page #{@page + 1}"}
              rel="next"
            >
              Next →
            </a>
          <% else %>
            <span class="pagination-btn is-disabled" aria-disabled="true" aria-label="Next page (unavailable)">
              Next →
            </span>
          <% end %>
        </li>

        <li :if={@show_first_last} class="pagination-item pagination-item--edge">
          <%= if @page < @total_pages do %>
            <a
              href={@page_path.(@total_pages)}
              class="pagination-btn"
              aria-label={"Last page, page #{@total_pages}"}
            >
              Last »
            </a>
          <% else %>
            <span class="pagination-btn is-disabled" aria-disabled="true" aria-label="Last page (unavailable)">
              Last »
            </span>
          <% end %>
        </li>
      </ul>
    </nav>
    """
  end
end
