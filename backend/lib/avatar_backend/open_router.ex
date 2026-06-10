defmodule AvatarBackend.OpenRouter do
  require Logger

  @default_model "google/gemini-2.5-flash-image"
  @model_aliases %{
    "google/nano-banana-2" => @default_model,
    "google/nano-banana-2-hd" => @default_model,
    "gemini-2.5-flash-image" => @default_model,
    "gemini-3.1-flash-image" => @default_model
  }
  @retryable_statuses [429, 500, 502, 503, 504]
  @chat_completions_url "https://openrouter.ai/api/v1/chat/completions"

  def handle_avatar(%{"action" => "generate"} = payload) do
    prompt = Map.get(payload, "prompt")

    if blank?(prompt) do
      {:error, "Prompt is required"}
    else
      run_model(Map.get(payload, "model"), prompt, Map.get(payload, "referenceImage"))
    end
  end

  def handle_avatar(%{"action" => "edit"} = payload) do
    base64_image = Map.get(payload, "base64Image")
    instruction = Map.get(payload, "instruction")

    cond do
      blank?(base64_image) or blank?(instruction) ->
        {:error, "base64Image and instruction are required"}

      true ->
        run_model(Map.get(payload, "model"), instruction, base64_image)
    end
  end

  def handle_avatar(_payload), do: {:error, :invalid_action}

  defp run_model(model, prompt, image) do
    with {:ok, api_key} <- fetch_api_key(),
         normalized_model <- normalize_model(model),
         {:ok, data} <-
           request_openrouter(
             api_key,
             normalized_model,
             prompt,
             image,
             image_config_for(model)
           ),
         {:ok, image_url} <- extract_image(data) do
      {:ok, image_url}
    end
  end

  defp request_openrouter(api_key, model, prompt, image, image_config, attempt \\ 1) do
    body =
      %{
        "model" => model,
        "messages" => [
          %{
            "role" => "user",
            "content" => user_content(prompt, image)
          }
        ],
        "modalities" => ["image", "text"],
        "image_config" => image_config,
        "stream" => false
      }
      |> :json.encode()
      |> IO.iodata_to_binary()

    headers = [
      {"authorization", "Bearer #{api_key}"},
      {"http-referer", System.get_env("OPENROUTER_HTTP_REFERER") || "https://avatar-forge.local"},
      {"x-title", "galx.ai"}
    ]

    case AvatarBackend.HttpClient.request(:post, @chat_completions_url, headers, body) do
      {:ok, {{_, status, _}, _headers, response_body}} when status in 200..299 ->
        decode_openrouter_response(response_body)

      {:ok, {{_, status, _}, _headers, _response_body}}
      when status in @retryable_statuses and attempt < 3 ->
        retry(status, attempt)
        request_openrouter(api_key, model, prompt, image, image_config, attempt + 1)

      {:ok, {{_, status, _}, _headers, response_body}} ->
        {:error, "OpenRouter API error (status #{status}): #{response_body}"}

      {:error, reason} when attempt < 3 ->
        retry(reason, attempt)
        request_openrouter(api_key, model, prompt, image, image_config, attempt + 1)

      {:error, reason} ->
        {:error, "OpenRouter API request failed: #{inspect(reason)}"}
    end
  end

  defp user_content(prompt, image) do
    content = [%{"type" => "text", "text" => prompt}]

    if blank?(image) do
      content
    else
      content ++
        [
          %{
            "type" => "image_url",
            "image_url" => %{"url" => image_url(image)}
          }
        ]
    end
  end

  defp image_url("data:" <> _ = value), do: value
  defp image_url("http://" <> _ = value), do: value
  defp image_url("https://" <> _ = value), do: value
  defp image_url(value), do: "data:image/png;base64,#{value}"

  defp image_config_for("google/nano-banana-2-hd") do
    %{"aspect_ratio" => "1:1", "image_size" => "4K"}
  end

  defp image_config_for(_model), do: %{"aspect_ratio" => "1:1", "image_size" => "1K"}

  defp retry(reason, attempt) do
    delay = trunc(:math.pow(2, attempt - 1) * 2_000)

    Logger.warning(
      "OpenRouter API attempt #{attempt} failed with #{inspect(reason)}. Retrying in #{delay}ms."
    )

    Process.sleep(delay)
  end

  defp decode_openrouter_response(response_body) do
    {:ok, :json.decode(response_body)}
  rescue
    _ -> {:error, "OpenRouter API returned invalid JSON"}
  end

  defp extract_image(%{
         "choices" => [
           %{
             "message" => %{
               "images" => [%{"image_url" => %{"url" => image_url}} | _]
             }
           }
           | _
         ]
       })
       when is_binary(image_url) and image_url != "" do
    {:ok, image_url}
  end

  defp extract_image(%{
         "choices" => [
           %{
             "message" => %{
               "images" => [%{"imageUrl" => %{"url" => image_url}} | _]
             }
           }
           | _
         ]
       })
       when is_binary(image_url) and image_url != "" do
    {:ok, image_url}
  end

  defp extract_image(%{"image" => image}) when is_binary(image) and image != "" do
    {:ok, image}
  end

  defp extract_image(_data), do: {:error, "No image generated by the OpenRouter model."}

  defp normalize_model(model) when is_map_key(@model_aliases, model), do: Map.fetch!(@model_aliases, model)
  defp normalize_model(model) when is_binary(model) and model != "", do: model
  defp normalize_model(_model), do: @default_model

  defp fetch_api_key do
    case System.get_env("OPENROUTER_API_KEY") || System.get_env("VITE_OPENROUTER_API_KEY") do
      nil -> {:error, "OpenRouter configuration missing. Please set OPENROUTER_API_KEY."}
      "" -> {:error, "OpenRouter configuration missing. Please set OPENROUTER_API_KEY."}
      value -> {:ok, value}
    end
  end

  defp blank?(value), do: !is_binary(value) or String.trim(value) == ""
end
