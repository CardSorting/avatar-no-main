defmodule AvatarBackend.Test.ImageStorageHttpClient do
  def request(method, url, headers, body \\ nil, opts \\ []) do
    send(self(), {:image_storage_request, method, url, headers, body, opts})

    case Process.get(:image_storage_responses, []) do
      [response | rest] ->
        Process.put(:image_storage_responses, rest)
        response

      [] ->
        {:error, :no_stubbed_response}
    end
  end
end

defmodule AvatarBackend.ImageStorageTest do
  use ExUnit.Case, async: false
  import ExUnit.CaptureLog

  @b2_keys [
    :b2_endpoint,
    :b2_region,
    :b2_bucket,
    :b2_key_id,
    :b2_app_key,
    :b2_public_url
  ]
  @test_keys [
    :image_storage_http_client,
    :b2_upload_attempts,
    :b2_retry_sleep_ms,
    :b2_cache_control,
    :b2_max_image_bytes
  ]

  setup do
    original = Map.new(@b2_keys ++ @test_keys, &{&1, Application.get_env(:avatar_backend, &1)})
    Enum.each(@b2_keys ++ @test_keys, &Application.delete_env(:avatar_backend, &1))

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

  test "uploads to B2 with retry and verifies the stored object" do
    configure_b2()
    image = png_bytes()

    Process.put(:image_storage_responses, [
      {:ok, {{~c"HTTP/1.1", 503, ~c"Service Unavailable"}, [], "busy"}},
      {:ok, {{~c"HTTP/1.1", 200, ~c"OK"}, [], ""}},
      {:ok,
       {{~c"HTTP/1.1", 200, ~c"OK"},
        [
          {"Content-Length", Integer.to_string(byte_size(image))},
          {"ETag", "\"#{md5_hex(image)}\""},
          {"x-amz-meta-sha256", sha256_hex(image)}
        ], ""}}
    ])

    assert AvatarBackend.ImageStorage.store_avatar_image(
             Base.encode64(image),
             "user-1",
             "request-1"
           ) ==
             {:ok, "https://cdn.example.test/avatars/user-1/request-1.png"}

    requests = requested_requests()
    assert [:put, :put, :head] = Enum.map(requests, & &1.method)

    put_headers = requests |> Enum.find(&(&1.method == :put)) |> Map.fetch!(:headers)
    assert header_value(put_headers, "content-md5") == Base.encode64(:crypto.hash(:md5, image))
    assert header_value(put_headers, "cache-control") == "public, max-age=31536000, immutable"
    assert header_value(put_headers, "content-type") == "image/png"
    assert header_value(put_headers, "x-amz-meta-sha256") == sha256_hex(image)
  end

  test "fails storage when B2 verification reports a different content length" do
    configure_b2()
    image = png_bytes()

    Process.put(:image_storage_responses, [
      {:ok, {{~c"HTTP/1.1", 200, ~c"OK"}, [], ""}},
      {:ok, {{~c"HTTP/1.1", 200, ~c"OK"}, [{~c"Content-Length", ~c"4"}], ""}}
    ])

    assert capture_log(fn ->
             assert AvatarBackend.ImageStorage.store_avatar_image(
                      Base.encode64(image),
                      "user-1",
                      "request-1"
                    ) ==
                      {:error, {:b2_upload_verify_failed, :content_length_mismatch}}
           end) =~ "B2 avatar upload verification failed"

    assert [:put, :head] = requested_methods()
  end

  test "fails storage when B2 verification reports a different etag" do
    configure_b2()
    image = png_bytes()

    Process.put(:image_storage_responses, [
      {:ok, {{~c"HTTP/1.1", 200, ~c"OK"}, [], ""}},
      {:ok,
       {{~c"HTTP/1.1", 200, ~c"OK"},
        [
          {"Content-Length", Integer.to_string(byte_size(image))},
          {~c"ETag", ~c"\"00000000000000000000000000000000\""}
        ], ""}}
    ])

    assert capture_log(fn ->
             assert AvatarBackend.ImageStorage.store_avatar_image(
                      Base.encode64(image),
                      "user-1",
                      "request-1"
                    ) ==
                      {:error, {:b2_upload_verify_failed, :etag_mismatch}}
           end) =~ "B2 avatar upload verification failed"

    assert [:put, :head] = requested_methods()
  end

  test "retries upstream image download before uploading to B2" do
    configure_b2()
    image = webp_bytes()

    Process.put(:image_storage_responses, [
      {:ok, {{~c"HTTP/1.1", 503, ~c"Service Unavailable"}, [], "busy"}},
      {:ok, {{~c"HTTP/1.1", 200, ~c"OK"}, [{~c"Content-Type", ~c"image/webp"}], image}},
      {:ok, {{~c"HTTP/1.1", 200, ~c"OK"}, [], ""}},
      {:ok,
       {{~c"HTTP/1.1", 200, ~c"OK"},
        [
          {"Content-Length", Integer.to_string(byte_size(image))},
          {"ETag", "\"#{md5_hex(image)}\""}
        ], ""}}
    ])

    assert AvatarBackend.ImageStorage.store_avatar_image(
             "https://example.com/generated.webp",
             "user-1",
             "request-1"
           ) == {:ok, "https://cdn.example.test/avatars/user-1/request-1.webp"}

    assert [:get, :get, :put, :head] = requested_methods()
  end

  test "rejects unsupported image bytes before uploading" do
    configure_b2()

    assert AvatarBackend.ImageStorage.store_avatar_image(
             Base.encode64("not an image"),
             "user-1",
             "request-1"
           ) == {:error, :unsupported_image_type}

    assert [] = requested_methods()
  end

  test "rejects images over the configured storage size limit" do
    configure_b2()
    image = png_bytes()
    Application.put_env(:avatar_backend, :b2_max_image_bytes, byte_size(image) - 1)

    assert AvatarBackend.ImageStorage.store_avatar_image(
             Base.encode64(image),
             "user-1",
             "request-1"
           ) == {:error, {:image_too_large, byte_size(image), byte_size(image) - 1}}

    assert [] = requested_methods()
  end

  test "uses detected image type instead of a mismatched data URL media type" do
    configure_b2()
    image = webp_bytes()

    Process.put(:image_storage_responses, [
      {:ok, {{~c"HTTP/1.1", 200, ~c"OK"}, [], ""}},
      {:ok,
       {{~c"HTTP/1.1", 200, ~c"OK"},
        [
          {"Content-Length", Integer.to_string(byte_size(image))},
          {"ETag", "\"#{md5_hex(image)}\""}
        ], ""}}
    ])

    assert capture_log(fn ->
             assert AvatarBackend.ImageStorage.store_avatar_image(
                      "data:image/png;base64,#{Base.encode64(image)}",
                      "user-1",
                      "request-1"
                    ) == {:ok, "https://cdn.example.test/avatars/user-1/request-1.webp"}
           end) =~ "Avatar image content type mismatch"

    requests = requested_requests()
    put_headers = requests |> Enum.find(&(&1.method == :put)) |> Map.fetch!(:headers)
    assert header_value(put_headers, "content-type") == "image/webp"
  end

  defp configure_b2 do
    Application.put_env(:avatar_backend, :b2_endpoint, "https://s3.example.test")
    Application.put_env(:avatar_backend, :b2_region, "us-test-1")
    Application.put_env(:avatar_backend, :b2_bucket, "avatar-bucket")
    Application.put_env(:avatar_backend, :b2_key_id, "key-id")
    Application.put_env(:avatar_backend, :b2_app_key, "app-key")
    Application.put_env(:avatar_backend, :b2_public_url, "https://cdn.example.test")

    Application.put_env(
      :avatar_backend,
      :image_storage_http_client,
      AvatarBackend.Test.ImageStorageHttpClient
    )

    Application.put_env(:avatar_backend, :b2_upload_attempts, 3)
    Application.put_env(:avatar_backend, :b2_retry_sleep_ms, 0)
    Application.put_env(:avatar_backend, :b2_cache_control, "public, max-age=31536000, immutable")
  end

  defp png_bytes do
    <<0x89, "PNG", 0x0D, 0x0A, 0x1A, 0x0A, "avatar">>
  end

  defp webp_bytes do
    <<"RIFF", 8::little-32, "WEBP", "avatar">>
  end

  defp requested_methods do
    requested_requests() |> Enum.map(& &1.method)
  end

  defp requested_requests, do: requested_requests([])

  defp requested_requests(requests) do
    receive do
      {:image_storage_request, method, url, headers, body, opts} ->
        requested_requests([
          %{method: method, url: url, headers: headers, body: body, opts: opts} | requests
        ])
    after
      0 -> Enum.reverse(requests)
    end
  end

  defp header_value(headers, target) do
    Enum.find_value(headers, fn {name, value} ->
      if name |> to_string() |> String.downcase() == target do
        to_string(value)
      end
    end)
  end

  defp md5_hex(value), do: :crypto.hash(:md5, value) |> Base.encode16(case: :lower)
  defp sha256_hex(value), do: :crypto.hash(:sha256, value) |> Base.encode16(case: :lower)
end
