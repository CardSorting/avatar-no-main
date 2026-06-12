defmodule AvatarBackendWeb.Forge.CollectionRoutes do
  @moduledoc false

  alias AvatarBackendWeb.Pagination

  defdelegate parse_page(param), to: Pagination

  def collection_path(page \\ 1)

  def collection_path(1), do: "/forge/collection"

  def collection_path(page) do
    "/forge/collection?" <> URI.encode_query(%{"page" => Integer.to_string(page)})
  end
end
