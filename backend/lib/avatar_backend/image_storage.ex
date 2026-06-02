defmodule AvatarBackend.ImageStorage do
  @moduledoc """
  Stores generated avatar images in an S3-compatible Backblaze B2 bucket.

  If B2 configuration is absent, storage is a no-op and the upstream image value
  is returned unchanged. If any B2 setting is present, all required settings must
  be present and uploads become part of the generation pipeline.
  """
  require Logger

  @service "s3"
  @terminal "aws4_request"
  @upload_timeout_ms 60_000
  @empty_payload_hash :crypto.hash(:sha256, "") |> Base.encode16(case: :lower)
  @retryable_statuses [408, 429, 500, 502, 503, 504]
  @default_cache_control "public, max-age=31536000, immutable"
  @default_max_image_bytes 20 * 1024 * 1024

  @required_keys [
    :b2_endpoint,
    :b2_region,
    :b2_bucket,
    :b2_key_id,
    :b2_app_key,
    :b2_public_url
  ]
  @upload_keys @required_keys -- [:b2_public_url]

  def store_avatar_image(source, uid, request_id)
      when is_binary(source) and is_binary(uid) and is_binary(request_id) do
    case config() do
      {:ok, :disabled} ->
        {:ok, source}

      {:ok, cfg} ->
        with {:ok, image} <- load_image(source),
             key <- object_key(uid, request_id, image.content_type),
             :ok <- upload(cfg, key, image) do
          {:ok, public_url(cfg, key)}
        end

      {:error, _reason} = error ->
        error
    end
  end

  def store_avatar_image(source, _uid, _request_id), do: {:ok, source}

  defp config do
    values =
      Map.new(@required_keys, fn key ->
        {key, Application.get_env(:avatar_backend, key)}
      end)

    present? = @upload_keys |> Enum.map(&Map.fetch!(values, &1)) |> Enum.any?(&present?/1)

    if present? do
      missing =
        values |> Enum.filter(fn {_key, value} -> !present?(value) end) |> Enum.map(&elem(&1, 0))

      case missing do
        [] ->
          {:ok,
           %{
             endpoint: String.trim_trailing(values.b2_endpoint, "/"),
             region: values.b2_region,
             bucket: values.b2_bucket,
             key_id: values.b2_key_id,
             app_key: values.b2_app_key,
             public_url: String.trim_trailing(values.b2_public_url, "/"),
             cache_control: b2_cache_control()
           }}

        missing ->
          {:error, {:b2_config_missing, missing}}
      end
    else
      {:ok, :disabled}
    end
  end

  defp load_image("data:" <> rest) do
    with [metadata, encoded] <- String.split(rest, ",", parts: 2),
         [content_type | _] <- String.split(metadata, ";", parts: 2),
         {:ok, body} <- Base.decode64(encoded, ignore: :whitespace) do
      normalize_loaded_image(body, content_type)
    else
      _ -> {:error, :invalid_image_data}
    end
  end

  defp load_image("http://" <> _ = url), do: download_image(url)
  defp load_image("https://" <> _ = url), do: download_image(url)

  defp load_image(encoded) when is_binary(encoded) do
    case Base.decode64(encoded, ignore: :whitespace) do
      {:ok, body} -> normalize_loaded_image(body, nil)
      :error -> {:error, :invalid_image_data}
    end
  end

  defp download_image(url) do
    case retry(fn -> http_client().request(:get, url, [], nil, timeout: @upload_timeout_ms) end) do
      {:ok, {{_, status, _}, headers, body}} when status in 200..299 ->
        normalize_loaded_image(body, response_content_type(headers))

      {:ok, {{_, status, _}, _headers, _body}} ->
        {:error, {:image_download_failed, status}}

      {:error, reason} ->
        {:error, {:image_download_unavailable, reason}}
    end
  end

  defp normalize_loaded_image(body, declared_content_type) when is_binary(body) do
    with :ok <- validate_image_size(body),
         {:ok, detected_content_type} <- detect_image_content_type(body) do
      maybe_warn_on_content_type_mismatch(declared_content_type, detected_content_type)
      {:ok, %{body: body, content_type: detected_content_type}}
    end
  end

  defp validate_image_size(<<>>), do: {:error, :empty_image_data}

  defp validate_image_size(body) do
    size = byte_size(body)
    limit = max_image_bytes()

    if size <= limit do
      :ok
    else
      {:error, {:image_too_large, size, limit}}
    end
  end

  defp detect_image_content_type(<<0x89, "PNG", 0x0D, 0x0A, 0x1A, 0x0A, _::binary>>),
    do: {:ok, "image/png"}

  defp detect_image_content_type(<<0xFF, 0xD8, 0xFF, _::binary>>), do: {:ok, "image/jpeg"}
  defp detect_image_content_type(<<"GIF87a", _::binary>>), do: {:ok, "image/gif"}
  defp detect_image_content_type(<<"GIF89a", _::binary>>), do: {:ok, "image/gif"}

  defp detect_image_content_type(<<"RIFF", _::binary-size(4), "WEBP", _::binary>>),
    do: {:ok, "image/webp"}

  defp detect_image_content_type(_body), do: {:error, :unsupported_image_type}

  defp maybe_warn_on_content_type_mismatch(nil, _detected_content_type), do: :ok

  defp maybe_warn_on_content_type_mismatch(declared_content_type, detected_content_type) do
    normalized = normalize_content_type(declared_content_type)

    if normalized != detected_content_type do
      Logger.warning(
        "Avatar image content type mismatch declared=#{normalized} detected=#{detected_content_type}; using detected type"
      )
    end
  end

  defp upload(cfg, key, %{body: body, content_type: content_type}) do
    url = "#{cfg.endpoint}/#{uri_path([cfg.bucket, key])}"
    payload_hash = sha256_hex(body)
    md5_base64 = md5_base64(body)
    md5_hex = md5_hex(body)

    headers =
      signed_headers(
        cfg,
        :put,
        key,
        payload_hash,
        [
          {"cache-control", cfg.cache_control},
          {"content-md5", md5_base64},
          {"content-type", content_type},
          {"x-amz-meta-sha256", payload_hash}
        ]
      )

    put_result =
      retry(fn ->
        http_client().request(:put, url, headers, body,
          content_type: content_type,
          timeout: @upload_timeout_ms
        )
      end)

    case put_result do
      {:ok, {{_, status, _}, _headers, _body}} when status in 200..299 ->
        verify_upload(cfg, key, byte_size(body), md5_hex, payload_hash)

      {:ok, {{_, status, _}, _headers, body}} ->
        Logger.error("B2 avatar upload failed status=#{status} body=#{inspect(body)}")
        {:error, {:b2_upload_failed, status}}

      {:error, reason} ->
        Logger.error("B2 avatar upload unavailable: #{inspect(reason)}")
        {:error, {:b2_upload_unavailable, reason}}
    end
  end

  defp verify_upload(cfg, key, expected_bytes, expected_md5_hex, expected_sha256_hex) do
    url = "#{cfg.endpoint}/#{uri_path([cfg.bucket, key])}"
    headers = signed_headers(cfg, :head, key, @empty_payload_hash, [])

    case retry(fn ->
           http_client().request(:head, url, headers, nil, timeout: @upload_timeout_ms)
         end) do
      {:ok, {{_, status, _}, headers, _body}} when status in 200..299 ->
        verify_response_headers(headers, expected_bytes, expected_md5_hex, expected_sha256_hex)

      {:ok, {{_, status, _}, _headers, body}} ->
        Logger.error(
          "B2 avatar upload verification failed status=#{status} body=#{inspect(body)}"
        )

        {:error, {:b2_upload_verify_failed, status}}

      {:error, reason} ->
        Logger.error("B2 avatar upload verification unavailable: #{inspect(reason)}")
        {:error, {:b2_upload_verify_unavailable, reason}}
    end
  end

  defp verify_response_headers(headers, expected_bytes, expected_md5_hex, expected_sha256_hex) do
    with :ok <- verify_content_length(headers, expected_bytes),
         :ok <- verify_etag(headers, expected_md5_hex),
         :ok <- verify_sha256_metadata(headers, expected_sha256_hex) do
      :ok
    end
  end

  defp verify_content_length(headers, expected_bytes) do
    case response_content_length(headers) do
      nil ->
        :ok

      ^expected_bytes ->
        :ok

      actual_bytes ->
        Logger.error(
          "B2 avatar upload verification failed expected_bytes=#{expected_bytes} actual_bytes=#{actual_bytes}"
        )

        {:error, {:b2_upload_verify_failed, :content_length_mismatch}}
    end
  end

  defp verify_etag(headers, expected_md5_hex) do
    case response_etag_md5(headers) do
      nil ->
        :ok

      ^expected_md5_hex ->
        :ok

      actual_md5_hex ->
        Logger.error(
          "B2 avatar upload verification failed expected_md5=#{expected_md5_hex} actual_etag=#{actual_md5_hex}"
        )

        {:error, {:b2_upload_verify_failed, :etag_mismatch}}
    end
  end

  defp verify_sha256_metadata(headers, expected_sha256_hex) do
    case response_sha256_metadata(headers) do
      nil ->
        :ok

      ^expected_sha256_hex ->
        :ok

      actual_sha256_hex ->
        Logger.error(
          "B2 avatar upload verification failed expected_sha256=#{expected_sha256_hex} actual_sha256=#{actual_sha256_hex}"
        )

        {:error, {:b2_upload_verify_failed, :sha256_metadata_mismatch}}
    end
  end

  defp signed_headers(cfg, method, key, payload_hash, request_headers) do
    host = URI.parse(cfg.endpoint).host
    now = DateTime.utc_now()
    amz_date = Calendar.strftime(now, "%Y%m%dT%H%M%SZ")
    short_date = Calendar.strftime(now, "%Y%m%d")

    signed_request_headers =
      request_headers
      |> Enum.reject(fn {_name, value} -> is_nil(value) end)
      |> Enum.concat([
        {"host", host},
        {"x-amz-content-sha256", payload_hash},
        {"x-amz-date", amz_date}
      ])
      |> canonical_headers()

    signed_header_names = signed_header_names(signed_request_headers)

    [
      {"authorization",
       authorization_header(
         cfg,
         method,
         key,
         payload_hash,
         amz_date,
         short_date,
         signed_request_headers,
         signed_header_names
       )},
      signed_request_headers
    ]
    |> List.flatten()
  end

  defp authorization_header(
         cfg,
         method,
         key,
         payload_hash,
         amz_date,
         short_date,
         signed_request_headers,
         signed_headers
       ) do
    credential_scope = "#{short_date}/#{cfg.region}/#{@service}/#{@terminal}"

    canonical_request =
      [
        method |> Atom.to_string() |> String.upcase(),
        "/" <> uri_path([cfg.bucket, key]),
        "",
        canonical_header_lines(signed_request_headers),
        "",
        signed_headers,
        payload_hash
      ]
      |> Enum.reject(&is_nil/1)
      |> Enum.join("\n")

    string_to_sign =
      [
        "AWS4-HMAC-SHA256",
        amz_date,
        credential_scope,
        sha256_hex(canonical_request)
      ]
      |> Enum.join("\n")

    signature =
      cfg.app_key
      |> signing_key(short_date, cfg.region)
      |> hmac(string_to_sign)
      |> Base.encode16(case: :lower)

    "AWS4-HMAC-SHA256 Credential=#{cfg.key_id}/#{credential_scope}, SignedHeaders=#{signed_headers}, Signature=#{signature}"
  end

  defp canonical_headers(headers) do
    headers
    |> Enum.map(fn {name, value} ->
      {name |> to_string() |> String.downcase(), value |> to_string() |> normalize_header_value()}
    end)
    |> Enum.sort_by(&elem(&1, 0))
  end

  defp signed_header_names(headers) do
    headers
    |> Enum.map(&elem(&1, 0))
    |> Enum.join(";")
  end

  defp canonical_header_lines(headers) do
    headers
    |> Enum.map(fn {name, value} -> "#{name}:#{value}" end)
    |> Enum.join("\n")
  end

  defp normalize_header_value(value) do
    value
    |> String.trim()
    |> String.replace(~r/\s+/, " ")
  end

  defp signing_key(secret, short_date, region) do
    ("AWS4" <> secret)
    |> hmac(short_date)
    |> hmac(region)
    |> hmac(@service)
    |> hmac(@terminal)
  end

  defp hmac(key, value), do: :crypto.mac(:hmac, :sha256, key, value)
  defp md5_base64(value), do: :crypto.hash(:md5, value) |> Base.encode64()
  defp md5_hex(value), do: :crypto.hash(:md5, value) |> Base.encode16(case: :lower)
  defp sha256_hex(value), do: :crypto.hash(:sha256, value) |> Base.encode16(case: :lower)

  defp object_key(uid, request_id, content_type) do
    "avatars/#{safe_segment(uid)}/#{safe_segment(request_id)}#{extension(content_type)}"
  end

  defp public_url(%{public_url: public_url, bucket: bucket}, key) do
    case URI.parse(public_url) do
      %{path: path} when is_binary(path) and path != "" and path != "/" ->
        "#{public_url}/#{uri_path([key])}"

      %{host: host} when is_binary(host) ->
        if String.ends_with?(host, "backblazeb2.com") do
          "#{public_url}/file/#{uri_path([bucket, key])}"
        else
          "#{public_url}/#{uri_path([key])}"
        end

      _ ->
        "#{public_url}/file/#{uri_path([bucket, key])}"
    end
  end

  defp uri_path(parts) do
    parts
    |> Enum.flat_map(&String.split(&1, "/", trim: true))
    |> Enum.map(fn part -> URI.encode(part, &URI.char_unreserved?/1) end)
    |> Enum.join("/")
  end

  defp safe_segment(value) do
    value
    |> String.replace(~r/[^A-Za-z0-9._-]/, "-")
    |> String.slice(0, 160)
  end

  defp extension("image/jpeg"), do: ".jpg"
  defp extension("image/webp"), do: ".webp"
  defp extension("image/gif"), do: ".gif"
  defp extension(_content_type), do: ".png"

  defp response_content_type(headers) do
    headers
    |> response_header_value("content-type")
    |> case do
      nil -> "image/png"
      content_type -> normalize_content_type(content_type)
    end
  end

  defp response_content_length(headers) do
    headers
    |> response_header_value("content-length")
    |> case do
      nil -> nil
      value -> value |> String.trim() |> Integer.parse()
    end
    |> case do
      {length, ""} when length >= 0 -> length
      _ -> nil
    end
  end

  defp response_etag_md5(headers) do
    headers
    |> response_header_value("etag")
    |> case do
      nil ->
        nil

      value ->
        value
        |> String.trim()
        |> String.trim("\"")
        |> String.downcase()
    end
    |> case do
      <<_::binary-size(32)>> = md5 -> if String.match?(md5, ~r/^[a-f0-9]{32}$/), do: md5
      _ -> nil
    end
  end

  defp response_sha256_metadata(headers) do
    headers
    |> response_header_value("x-amz-meta-sha256")
    |> case do
      nil ->
        nil

      value ->
        value
        |> String.trim()
        |> String.downcase()
    end
    |> case do
      <<_::binary-size(64)>> = sha -> if String.match?(sha, ~r/^[a-f0-9]{64}$/), do: sha
      _ -> nil
    end
  end

  defp response_header_value(headers, target) do
    Enum.find_value(headers, fn
      {key, value} ->
        if key |> to_string() |> String.downcase() == target do
          to_string(value)
        end

      _ ->
        nil
    end)
  end

  defp normalize_content_type(value) when is_binary(value) do
    value
    |> String.split(";", parts: 2)
    |> hd()
    |> String.trim()
    |> String.downcase()
    |> case do
      "image/jpeg" -> "image/jpeg"
      "image/jpg" -> "image/jpeg"
      "image/webp" -> "image/webp"
      "image/gif" -> "image/gif"
      "image/png" -> "image/png"
      _ -> "image/png"
    end
  end

  defp present?(value), do: is_binary(value) and String.trim(value) != ""

  defp b2_cache_control do
    Application.get_env(:avatar_backend, :b2_cache_control, @default_cache_control)
  end

  defp max_image_bytes do
    Application.get_env(:avatar_backend, :b2_max_image_bytes, @default_max_image_bytes)
  end

  defp retry(fun), do: retry(fun, upload_attempts(), 1)

  defp retry(fun, attempts, attempt) do
    case fun.() do
      {:ok, {{_, status, _}, _headers, _body}}
      when status in @retryable_statuses and attempt < attempts ->
        sleep_before_retry(attempt)
        retry(fun, attempts, attempt + 1)

      {:error, _reason} when attempt < attempts ->
        sleep_before_retry(attempt)
        retry(fun, attempts, attempt + 1)

      result ->
        result
    end
  end

  defp sleep_before_retry(attempt) do
    if retry_sleep_ms() > 0 do
      Process.sleep(retry_sleep_ms() * attempt)
    end
  end

  defp upload_attempts do
    Application.get_env(:avatar_backend, :b2_upload_attempts, 3)
  end

  defp retry_sleep_ms do
    Application.get_env(:avatar_backend, :b2_retry_sleep_ms, 250)
  end

  defp http_client do
    Application.get_env(:avatar_backend, :image_storage_http_client, AvatarBackend.HttpClient)
  end
end
