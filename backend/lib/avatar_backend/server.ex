defmodule AvatarBackend.Server do
  require Logger

  @read_timeout 15_000
  @max_body_bytes 12_000_000

  def child_spec(opts) do
    %{
      id: __MODULE__,
      start: {__MODULE__, :start_link, [opts]},
      restart: :permanent,
      type: :worker
    }
  end

  def start_link(opts) do
    Task.start_link(fn -> listen!(Keyword.fetch!(opts, :port)) end)
  end

  defp listen!(port) do
    {:ok, listen_socket} =
      :gen_tcp.listen(port, [
        :binary,
        packet: :raw,
        active: false,
        reuseaddr: true
      ])

    Logger.info("Avatar backend listening on http://localhost:#{port}")
    accept_loop(listen_socket)
  end

  defp accept_loop(listen_socket) do
    {:ok, socket} = :gen_tcp.accept(listen_socket)
    Task.start(fn -> handle_socket(socket) end)
    accept_loop(listen_socket)
  end

  defp handle_socket(socket) do
    case read_request(socket) do
      {:ok, request} ->
        response = route(request)
        send_response(socket, response)

      {:error, reason} ->
        Logger.warning("Bad HTTP request: #{inspect(reason)}")
        send_response(socket, {400, %{"error" => "Bad request"}})
    end
  after
    :gen_tcp.close(socket)
  end

  defp read_request(socket, buffer \\ "") do
    case :gen_tcp.recv(socket, 0, @read_timeout) do
      {:ok, chunk} ->
        buffer = buffer <> chunk

        with {:ok, header_blob, body} <- split_headers(buffer),
             {:ok, request_line, headers} <- parse_headers(header_blob),
             {:ok, method, path} <- parse_request_line(request_line),
             {:ok, body} <- read_body(socket, headers, body) do
          {:ok, %{method: method, path: path, headers: headers, body: body}}
        else
          :more -> read_request(socket, buffer)
          error -> error
        end

      {:error, reason} ->
        {:error, reason}
    end
  end

  defp split_headers(buffer) do
    case :binary.match(buffer, "\r\n\r\n") do
      {index, 4} ->
        <<header_blob::binary-size(index), _separator::binary-size(4), body::binary>> = buffer
        {:ok, header_blob, body}

      :nomatch ->
        :more
    end
  end

  defp parse_headers(header_blob) do
    case String.split(header_blob, "\r\n") do
      [request_line | header_lines] ->
        headers =
          Enum.reduce(header_lines, %{}, fn line, acc ->
            case String.split(line, ":", parts: 2) do
              [key, value] -> Map.put(acc, String.downcase(key), String.trim(value))
              _ -> acc
            end
          end)

        {:ok, request_line, headers}

      _ ->
        {:error, :missing_request_line}
    end
  end

  defp parse_request_line(line) do
    case String.split(line, " ") do
      [method, path | _] -> {:ok, method, path}
      _ -> {:error, :invalid_request_line}
    end
  end

  defp read_body(socket, headers, body) do
    content_length = headers |> Map.get("content-length", "0") |> String.to_integer()

    cond do
      content_length > @max_body_bytes ->
        {:error, :body_too_large}

      byte_size(body) >= content_length ->
        <<complete::binary-size(content_length), _rest::binary>> = body
        {:ok, complete}

      true ->
        case :gen_tcp.recv(socket, content_length - byte_size(body), @read_timeout) do
          {:ok, chunk} -> read_body(socket, headers, body <> chunk)
          {:error, reason} -> {:error, reason}
        end
    end
  end

  defp route(%{method: "OPTIONS"}), do: {204, ""}
  defp route(%{method: "GET", path: "/health"}), do: {200, %{"status" => "ok"}}

  defp route(%{method: "POST", path: "/api/avatar", body: body}) do
    with {:ok, payload} <- decode_json(body),
         {:ok, image_url} <- AvatarBackend.Cloudflare.handle_avatar(payload) do
      {200, %{"imageUrl" => image_url}}
    else
      {:error, :bad_json} ->
        {400, %{"error" => "Request body must be valid JSON"}}

      {:error, :invalid_action} ->
        {400, %{"error" => "Invalid action"}}

      {:error, "Prompt is required"} ->
        {400, %{"error" => "Prompt is required"}}

      {:error, "base64Image and instruction are required"} ->
        {400, %{"error" => "base64Image and instruction are required"}}

      {:error, message} when is_binary(message) ->
        {500, %{"error" => message}}

      error ->
        {500, %{"error" => inspect(error)}}
    end
  rescue
    error ->
      Logger.error("Avatar request failed: #{Exception.message(error)}")
      {500, %{"error" => "Internal server error"}}
  end

  defp route(_request), do: {404, %{"error" => "Not found"}}

  defp decode_json(""), do: {:ok, %{}}

  defp decode_json(body) do
    {:ok, :json.decode(body)}
  rescue
    _ -> {:error, :bad_json}
  end

  defp send_response(socket, {status, body}) when is_map(body) do
    body = body |> :json.encode() |> IO.iodata_to_binary()
    send_response(socket, {status, body, [{"content-type", "application/json"}]})
  end

  defp send_response(socket, {status, body}) when is_binary(body) do
    send_response(socket, {status, body, [{"content-type", "text/plain"}]})
  end

  defp send_response(socket, {status, body, headers}) do
    origin = Application.fetch_env!(:avatar_backend, :frontend_origin)

    all_headers =
      [
        {"access-control-allow-origin", origin},
        {"access-control-allow-methods", "GET,POST,OPTIONS"},
        {"access-control-allow-headers", "content-type"},
        {"content-length", byte_size(body) |> Integer.to_string()},
        {"connection", "close"}
      ] ++ headers

    header_blob =
      all_headers
      |> Enum.map(fn {key, value} -> "#{key}: #{value}\r\n" end)
      |> Enum.join()

    response = "HTTP/1.1 #{status} #{reason_phrase(status)}\r\n#{header_blob}\r\n#{body}"
    :gen_tcp.send(socket, response)
  end

  defp reason_phrase(200), do: "OK"
  defp reason_phrase(204), do: "No Content"
  defp reason_phrase(400), do: "Bad Request"
  defp reason_phrase(404), do: "Not Found"
  defp reason_phrase(500), do: "Internal Server Error"
  defp reason_phrase(_), do: "OK"
end
