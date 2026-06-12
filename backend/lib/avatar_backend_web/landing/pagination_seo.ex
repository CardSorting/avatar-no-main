defmodule AvatarBackendWeb.Landing.PaginationSeo do
  @moduledoc false

  defdelegate head_assigns(pagination, page_path), to: AvatarBackendWeb.PaginationSeo
  defdelegate assign_head(socket, pagination, page_path), to: AvatarBackendWeb.PaginationSeo
  defdelegate clear_head(socket), to: AvatarBackendWeb.PaginationSeo
end
