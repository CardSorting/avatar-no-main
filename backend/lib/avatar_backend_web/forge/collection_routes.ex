defmodule AvatarBackendWeb.Forge.CollectionRoutes do
  @moduledoc false

  def parse_page(nil), do: 1

  def parse_page(page) when is_binary(page) do
    case Integer.parse(page) do
      {num, _} when num > 0 -> num
      _ -> 1
    end
  end

  def parse_page(page) when is_integer(page) and page > 0, do: page
  def parse_page(_), do: 1

  def collection_path(page \\ 1)

  def collection_path(1), do: "/forge/collection"

  def collection_path(page) do
    "/forge/collection?" <> URI.encode_query(%{"page" => Integer.to_string(page)})
  end
end
