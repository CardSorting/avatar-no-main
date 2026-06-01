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
             public_url: String.trim_trailing(values.b2_public_url, "/")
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
      {:ok, %{body: body, content_type: normalize_content_type(content_type)}}
    else
      _ -> {:error, :invalid_image_data}
    end
  end

  defp load_image("http://" <> _ = url), do: download_image(url)
  defp load_image("https://" <> _ = url), do: download_image(url)

  defp load_image(encoded) when is_binary(encoded) do
    case Base.decode64(encoded, ignore: :whitespace) do
      {:ok, body} -> {:ok, %{body: body, content_type: "image/png"}}
      :error -> {:error, :invalid_image_data}
    end
  end

  defp download_image(url) do
    case AvatarBackend.HttpClient.request(:get, url, [], nil, timeout: @upload_timeout_ms) do
      {:ok, {{_, status, _}, headers, body}} when status in 200..299 ->
        {:ok, %{body: body, content_type: response_content_type(headers)}}

      {:ok, {{_, status, _}, _headers, _body}} ->
        {:error, {:image_download_failed, status}}

      {:error, reason} ->
        {:error, {:image_download_unavailable, reason}}
    end
  end

  defp upload(cfg, key, %{body: body, content_type: content_type}) do
    url = "#{cfg.endpoint}/#{uri_path([cfg.bucket, key])}"
    uri = URI.parse(cfg.endpoint)
    host = uri.host
    now = DateTime.utc_now()
    amz_date = Calendar.strftime(now, "%Y%m%dT%H%M%SZ")
    short_date = Calendar.strftime(now, "%Y%m%d")
    payload_hash = sha256_hex(body)

    headers = [
      {"authorization",
       authorization_header(cfg, host, key, content_type, payload_hash, amz_date, short_date)},
      {"host", host},
      {"x-amz-content-sha256", payload_hash},
      {"x-amz-date", amz_date}
    ]

    case AvatarBackend.HttpClient.request(:put, url, headers, body,
           content_type: content_type,
           timeout: @upload_timeout_ms
         ) do
      {:ok, {{_, status, _}, _headers, _body}} when status in 200..299 ->
        :ok

      {:ok, {{_, status, _}, _headers, body}} ->
        Logger.error("B2 avatar upload failed status=#{status} body=#{inspect(body)}")
        {:error, {:b2_upload_failed, status}}

      {:error, reason} ->
        Logger.error("B2 avatar upload unavailable: #{inspect(reason)}")
        {:error, {:b2_upload_unavailable, reason}}
    end
  end

  defp authorization_header(cfg, host, key, content_type, payload_hash, amz_date, short_date) do
    credential_scope = "#{short_date}/#{cfg.region}/#{@service}/#{@terminal}"
    signed_headers = "content-type;host;x-amz-content-sha256;x-amz-date"

    canonical_request =
      [
        "PUT",
        "/" <> uri_path([cfg.bucket, key]),
        "",
        "content-type:#{content_type}",
        "host:#{host}",
        "x-amz-content-sha256:#{payload_hash}",
        "x-amz-date:#{amz_date}",
        "",
        signed_headers,
        payload_hash
      ]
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

  defp signing_key(secret, short_date, region) do
    ("AWS4" <> secret)
    |> hmac(short_date)
    |> hmac(region)
    |> hmac(@service)
    |> hmac(@terminal)
  end

  defp hmac(key, value), do: :crypto.mac(:hmac, :sha256, key, value)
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
    |> Enum.find_value(fn
      {key, value} ->
        if key |> to_string() |> String.downcase() == "content-type" do
          value |> to_string() |> normalize_content_type()
        end

      _ ->
        nil
    end)
    |> case do
      nil -> "image/png"
      content_type -> content_type
    end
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
end
