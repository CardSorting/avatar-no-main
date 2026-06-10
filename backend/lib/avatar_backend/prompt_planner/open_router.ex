defmodule AvatarBackend.PromptPlanner.OpenRouter do
  @moduledoc """
  OpenRouter-backed procedural prompt planner using a Gemini text model.
  """
  @behaviour AvatarBackend.PromptPlanner

  require Logger

  @chat_completions_url "https://openrouter.ai/api/v1/chat/completions"
  @default_model "google/gemini-2.5-flash"
  @retryable_statuses [429, 500, 502, 503, 504]

  @impl true
  def generate(%{count: count, recipe: recipe, max_prompt_chars: max_prompt_chars})
      when is_integer(count) and count > 0 and is_map(recipe) do
    with {:ok, api_key} <- fetch_api_key(),
         {:ok, body} <-
           request_openrouter(api_key, planner_model(), count, recipe, max_prompt_chars),
         {:ok, prompts} <- extract_prompts(body) do
      {:ok, prompts}
    end
  end

  def generate(_request), do: {:error, :invalid_procedural_request}

  defp request_openrouter(api_key, model, count, recipe, max_prompt_chars, attempt \\ 1) do
    body =
      %{
        "model" => model,
        "messages" => [
          %{
            "role" => "system",
            "content" => planner_system_prompt(recipe)
          },
          %{
            "role" => "user",
            "content" => planner_user_prompt(count, recipe, max_prompt_chars)
          }
        ],
        "temperature" => 0.85,
        "stream" => false
      }
      |> Jason.encode!()

    headers = [
      {"authorization", "Bearer #{api_key}"},
      {"http-referer", System.get_env("OPENROUTER_HTTP_REFERER") || "https://avatar-forge.local"},
      {"x-title", "galx.ai"}
    ]

    case AvatarBackend.HttpClient.request(:post, @chat_completions_url, headers, body) do
      {:ok, {{_, status, _}, _headers, response_body}} when status in 200..299 ->
        decode_json(response_body)

      {:ok, {{_, status, _}, _headers, _response_body}}
      when status in @retryable_statuses and attempt < 3 ->
        retry(status, attempt)
        request_openrouter(api_key, model, count, recipe, max_prompt_chars, attempt + 1)

      {:ok, {{_, status, _}, _headers, response_body}} ->
        {:error,
         {:procedural_prompt_planner_failed, "OpenRouter status #{status}: #{response_body}"}}

      {:error, reason} when attempt < 3 ->
        retry(reason, attempt)
        request_openrouter(api_key, model, count, recipe, max_prompt_chars, attempt + 1)

      {:error, reason} ->
        {:error, {:procedural_prompt_planner_failed, reason}}
    end
  end

  defp planner_system_prompt(recipe) when is_map(recipe) do
    if style_edit_task?(recipe) do
      """
      You are a procedural style-edit prompt planner for avatar image collections.
      Return only strict JSON with this shape: {"prompts":["..."]}.
      Produce concrete image edit prompts that preserve identity, face, pose, and composition from the base avatar unless the edit explicitly changes styling.
      Each prompt must be unique across wardrobe, hair, accessories, lighting, color grade, and background direction.
      When parentPrompt is provided, treat it as the immediate styled reference—not the raw basePrompt.
      Avoid numbering, markdown, quoted labels, repeated sentence structure, duplicate axes from existingEdits, and unsafe content.
      """
    else
      """
      You are a procedural image-prompt planner for avatar generation.
      Return only strict JSON with this shape: {"prompts":["..."]}.
      Produce concrete final image prompts, not explanations.
      Each prompt must be unique in style, composition, camera/framing, lighting, and visual flow.
      Avoid numbering, markdown, quoted labels, repeated sentence structure, and unsafe content.
      """
    end
  end

  defp style_edit_task?(recipe) do
    case Map.get(recipe, "task") || Map.get(recipe, :task) do
      task when is_binary(task) -> String.contains?(String.downcase(task), "edit")
      _ -> false
    end
  end

  defp planner_user_prompt(count, recipe, max_prompt_chars) do
    safe_recipe =
      recipe
      |> strip_large_media()
      |> Jason.encode!()

    style_edit_hint =
      if style_edit_task?(recipe) do
        dimensions = Map.get(recipe, "dimensions") || Map.get(recipe, :dimensions)

        dimension_hint =
          case dimensions do
            list when is_list(list) and list != [] ->
              "\nCover distinct values across these styling dimensions: #{Jason.encode!(list)}."

            _ ->
              ""
          end

        existing = Map.get(recipe, "existingEdits") || Map.get(recipe, :existing_edits) || []

        existing_hint =
          if existing == [] do
            ""
          else
            "\nDo not repeat styling axes already covered by existingEdits in the recipe payload."
          end

        parent_hint =
          case Map.get(recipe, "parentPrompt") || Map.get(recipe, :parent_prompt) do
            prompt when is_binary(prompt) and prompt != "" ->
              "\nThe immediate parent styled avatar prompt is provided as parentPrompt."

            _ ->
              ""
          end

        "\nThese are style-edit prompts for one avatar collection tier, not fresh avatar concepts.#{dimension_hint}#{existing_hint}#{parent_hint}"
      else
        ""
      end

    """
    Generate exactly #{count} unique avatar image prompts.
    Every prompt must be under #{max_prompt_chars} characters.
    Use the recipe as constraints and creative direction, not as text to copy:
    #{safe_recipe}#{style_edit_hint}
    """
  end

  defp strip_large_media(recipe) do
    recipe
    |> Map.drop(["referenceImage", :reference_image, "base64Image", :base64_image])
    |> Map.put("hasReferenceImage", has_reference?(recipe))
  end

  defp has_reference?(recipe) do
    case Map.get(recipe, "referenceImage") || Map.get(recipe, :reference_image) do
      value when is_binary(value) and value != "" -> true
      _ -> false
    end
  end

  defp extract_prompts(%{
         "choices" => [%{"message" => %{"content" => content}} | _]
       })
       when is_binary(content) do
    content
    |> strip_code_fence()
    |> Jason.decode()
    |> case do
      {:ok, %{"prompts" => prompts}} when is_list(prompts) -> {:ok, prompts}
      _ -> {:error, :invalid_procedural_prompt_response}
    end
  end

  defp extract_prompts(_data), do: {:error, :invalid_procedural_prompt_response}

  defp strip_code_fence(content) do
    content
    |> String.trim()
    |> String.replace(~r/^```(?:json)?\s*/i, "")
    |> String.replace(~r/\s*```$/, "")
  end

  defp retry(reason, attempt) do
    delay = trunc(:math.pow(2, attempt - 1) * 1_000)

    Logger.warning(
      "Prompt planner attempt #{attempt} failed with #{inspect(reason)}; retrying in #{delay}ms"
    )

    Process.sleep(delay)
  end

  defp decode_json(body) do
    {:ok, Jason.decode!(body)}
  rescue
    _ -> {:error, :invalid_procedural_prompt_response}
  end

  defp planner_model do
    Application.get_env(:avatar_backend, __MODULE__, [])
    |> Keyword.get(:model, System.get_env("PROCEDURAL_PROMPT_MODEL") || @default_model)
  end

  defp fetch_api_key do
    case System.get_env("OPENROUTER_API_KEY") || System.get_env("VITE_OPENROUTER_API_KEY") do
      nil -> {:error, {:procedural_prompt_planner_failed, :missing_openrouter_api_key}}
      "" -> {:error, {:procedural_prompt_planner_failed, :missing_openrouter_api_key}}
      value -> {:ok, value}
    end
  end
end
