defmodule AvatarBackendWeb.Forge.Routes do
  @moduledoc false

  def index_path(1), do: "/forge"

  def index_path(page) when is_integer(page) and page > 1 do
    "/forge?" <> URI.encode_query(%{"page" => Integer.to_string(page)})
  end

  def cases_path(page \\ 1, filter \\ "all")

  def cases_path(1, "all"), do: "/forge/cases"

  def cases_path(page, "all") when is_integer(page) and page > 1 do
    "/forge/cases?" <> URI.encode_query(%{"page" => Integer.to_string(page)})
  end

  def cases_path(1, filter) when is_binary(filter) and filter != "all" do
    "/forge/cases?" <> URI.encode_query(%{"filter" => filter})
  end

  def cases_path(page, filter) when is_integer(page) and page > 1 and is_binary(filter) do
    params = %{"page" => Integer.to_string(page)}
    params = if filter == "all", do: params, else: Map.put(params, "filter", filter)
    "/forge/cases?" <> URI.encode_query(params)
  end
end
