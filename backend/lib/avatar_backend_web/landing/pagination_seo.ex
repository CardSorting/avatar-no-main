defmodule AvatarBackendWeb.Landing.PaginationSeo do
  @moduledoc false

  @doc """
  Head link assigns for paginated pages (`canonical`, `prev`, `next`).
  """
  @spec head_assigns(map(), (pos_integer() -> String.t())) :: %{
          canonical_path: String.t(),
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

  @doc "Assigns canonical/prev/next head link paths on a LiveView socket."
  @spec assign_head(Phoenix.LiveView.Socket.t(), map(), (pos_integer() -> String.t())) ::
          Phoenix.LiveView.Socket.t()
  def assign_head(socket, pagination, page_path) do
    Phoenix.Component.assign(socket, head_assigns(pagination, page_path))
  end
end
