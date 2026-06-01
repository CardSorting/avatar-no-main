defmodule AvatarBackend.HttpClient do
  @default_timeout_ms 15_000

  def request(method, url, headers, body \\ nil, opts \\ []) do
    timeout = Keyword.get(opts, :timeout, http_timeout_ms())
    body_format = Keyword.get(opts, :body_format, :binary)

    charlist_url = to_charlist(url)
    charlist_headers = Enum.map(headers, fn {k, v} -> {to_charlist(k), to_charlist(v)} end)

    http_options = [{:timeout, timeout}]
    options = [{:body_format, body_format}]

    case body do
      nil ->
        :httpc.request(method, {charlist_url, charlist_headers}, http_options, options)

      body when is_binary(body) ->
        content_type = Keyword.get(opts, :content_type, "application/json")

        :httpc.request(
          method,
          {charlist_url, charlist_headers, to_charlist(content_type), body},
          http_options,
          options
        )
    end
  end

  defp http_timeout_ms do
    Application.get_env(:avatar_backend, :http_timeout_ms, @default_timeout_ms)
  end
end
