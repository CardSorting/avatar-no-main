defmodule AvatarBackend.ImageStorageTest do
  use ExUnit.Case, async: false

  @b2_keys [
    :b2_endpoint,
    :b2_region,
    :b2_bucket,
    :b2_key_id,
    :b2_app_key,
    :b2_public_url
  ]

  setup do
    original = Map.new(@b2_keys, &{&1, Application.get_env(:avatar_backend, &1)})
    Enum.each(@b2_keys, &Application.delete_env(:avatar_backend, &1))

    on_exit(fn ->
      Enum.each(original, fn
        {key, nil} -> Application.delete_env(:avatar_backend, key)
        {key, value} -> Application.put_env(:avatar_backend, key, value)
      end)
    end)
  end

  test "returns the source unchanged when B2 is not configured" do
    source = "https://example.com/generated.png"

    assert AvatarBackend.ImageStorage.store_avatar_image(source, "user-1", "request-1") ==
             {:ok, source}
  end

  test "default CDN URL alone does not enable B2 uploads" do
    Application.put_env(:avatar_backend, :b2_public_url, "https://cdn.galx.ai")
    source = "https://example.com/generated.png"

    assert AvatarBackend.ImageStorage.store_avatar_image(source, "user-1", "request-1") ==
             {:ok, source}
  end

  test "reports missing config when B2 is partially configured" do
    Application.put_env(:avatar_backend, :b2_endpoint, "https://s3.example.test")

    assert {:error, {:b2_config_missing, missing}} =
             AvatarBackend.ImageStorage.store_avatar_image("aW1hZ2U=", "user-1", "request-1")

    assert :b2_app_key in missing
    assert :b2_bucket in missing
    refute :b2_endpoint in missing
  end
end
