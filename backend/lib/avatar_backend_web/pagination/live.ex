defmodule AvatarBackendWeb.Pagination.Live do
  @moduledoc false

  import Phoenix.Component, only: [assign: 3]

  alias AvatarBackendWeb.{Pagination, PaginationSeo}

  @type path_fn :: (pos_integer() -> String.t())
  @type finalize_result ::
          {:ok, Phoenix.LiveView.Socket.t()} | {:redirect, String.t()}

  @doc """
  Redirects when `requested_page` was clamped, otherwise assigns pagination view state.
  """
  @spec finalize(Phoenix.LiveView.Socket.t(), pos_integer(), map(), path_fn()) ::
          finalize_result()
  def finalize(socket, requested_page, pagination, path_fn) do
    if Pagination.needs_redirect?(requested_page, pagination) do
      {:redirect, path_fn.(pagination.page)}
    else
      {:ok, assign_view(socket, pagination, path_fn)}
    end
  end

  @doc "Assigns pagination, page items, and optional SEO head links."
  @spec assign_view(Phoenix.LiveView.Socket.t(), map(), path_fn()) ::
          Phoenix.LiveView.Socket.t()
  def assign_view(socket, pagination, path_fn) do
    socket
    |> assign(:pagination, pagination)
    |> assign(:paginated_items, pagination.items)
    |> assign_seo(pagination, path_fn)
  end

  @doc "Clears pagination SEO head link assigns."
  @spec clear(Phoenix.LiveView.Socket.t()) :: Phoenix.LiveView.Socket.t()
  def clear(socket), do: PaginationSeo.clear_head(socket)

  defp assign_seo(socket, pagination, path_fn) do
    if pagination.total > 0 do
      PaginationSeo.assign_head(socket, pagination, path_fn)
    else
      PaginationSeo.clear_head(socket)
    end
  end
end
