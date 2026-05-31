defmodule AvatarBackend.HttpClient do
  @default_timeout_ms 15_000

  def request(method, url, headers, body \\ nil, opts \\ []) do
    timeout = Keyword.get(opts, :timeout, http_timeout_ms())
    body_format = Keyword.get(opts, :body_format, :binary)

    charlist_url = to_charlist(url)
    charlist_headers = Enum.map(headers, fn {k, v} -> {to_charlist(k), to_charlist(v)} end)

    request =
      case body do
        nil ->
          {method, {charlist_url, charlist_headers}}

        body when is_binary(body) ->
          content_type = Keyword.get(opts, :content_type, "application/json")
          {method, {charlist_url, charlist_headers, to_charlist(content_type), body}}
      end

    :httpc.request(request, [{:timeout, timeout}, {:body_format, body_format}])
  end

  defp http_timeout_ms do
    Application.get_env(:avatar_backend, :http_timeout_ms, @default_timeout_ms)
  end
end
