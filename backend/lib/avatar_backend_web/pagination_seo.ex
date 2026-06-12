defmodule AvatarBackendWeb.PaginationSeo do
  @moduledoc false

  @doc """
  Head link assigns for paginated pages (`canonical`, `prev`, `next`).
  """
  @spec head_assigns(map(), (pos_integer() -> String.t())) :: %{
          canonical_path: String.t() | nil,
          pagination_prev_path: String.t() | nil,
          pagination_next_path: String.t() | nil
        }
  def head_assigns(%{page: page, total_pages: total_pages}, page_path) do
    %{
      canonical_path: page_path.(page),
      pagination_prev_path: if(page > 1, do: page_path.(page - 1)),
      pagination_next_path: if(page < total_pages, do: page_path.(page + 1))
    }
  end

  @spec assign_head(Phoenix.LiveView.Socket.t(), map(), (pos_integer() -> String.t())) ::
          Phoenix.LiveView.Socket.t()
  def assign_head(socket, pagination, page_path) do
    Phoenix.Component.assign(socket, head_assigns(pagination, page_path))
  end

  @spec clear_head(Phoenix.LiveView.Socket.t()) :: Phoenix.LiveView.Socket.t()
  def clear_head(socket) do
    Phoenix.Component.assign(socket,
      canonical_path: nil,
      pagination_prev_path: nil,
      pagination_next_path: nil
    )
  end
end
