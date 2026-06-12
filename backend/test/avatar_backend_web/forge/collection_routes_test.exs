defmodule AvatarBackendWeb.Forge.CollectionRoutesTest do
  use ExUnit.Case, async: true

  alias AvatarBackendWeb.Forge.CollectionRoutes

  test "collection path omits page 1" do
    assert CollectionRoutes.collection_path() == "/forge/collection"
    assert CollectionRoutes.collection_path(1) == "/forge/collection"
  end

  test "collection path includes page query" do
    assert CollectionRoutes.collection_path(2) == "/forge/collection?page=2"
  end
end
