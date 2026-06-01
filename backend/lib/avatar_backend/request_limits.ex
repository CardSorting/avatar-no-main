defmodule AvatarBackend.RequestLimits do
  @allowed_models [
    "google/nano-banana-2",
    "google/nano-banana-2-hd",
    "google/gemini-2.5-flash-image",
    "gemini-2.5-flash-image",
    "gemini-3.1-flash-image"
  ]

  @max_prompt_chars 4_000
  @max_instruction_chars 4_000
  @max_reference_image_chars 12_000_000
  @max_base64_image_chars 12_000_000

  def allowed_models, do: @allowed_models

  def validate_avatar_payload(payload) when is_map(payload) do
    with :ok <- validate_action(Map.get(payload, "action")),
         :ok <- validate_model(Map.get(payload, "model")),
         :ok <- validate_prompt_fields(payload) do
      :ok
    end
  end

  def validate_avatar_payload(_payload), do: {:error, :bad_json}

  defp validate_action(action) when action in ["generate", "edit"], do: :ok
  defp validate_action(_action), do: {:error, :invalid_action}

  defp validate_model(nil), do: :ok

  defp validate_model(model) when is_binary(model) do
    if model in @allowed_models do
      :ok
    else
      {:error, :invalid_model}
    end
  end

  defp validate_model(_model), do: {:error, :invalid_model}

  defp validate_prompt_fields(%{"action" => "generate"} = payload) do
    with :ok <- validate_optional_string(Map.get(payload, "prompt"), @max_prompt_chars, :missing_prompt),
         :ok <- validate_optional_string(Map.get(payload, "referenceImage"), @max_reference_image_chars, :ok) do
      if blank?(Map.get(payload, "prompt")) do
        {:error, :missing_prompt}
      else
        :ok
      end
    end
  end

  defp validate_prompt_fields(%{"action" => "edit"} = payload) do
    with :ok <- validate_optional_string(Map.get(payload, "base64Image"), @max_base64_image_chars, :missing_image),
         :ok <- validate_optional_string(Map.get(payload, "instruction"), @max_instruction_chars, :missing_instruction) do
      cond do
        blank?(Map.get(payload, "base64Image")) -> {:error, :missing_image}
        blank?(Map.get(payload, "instruction")) -> {:error, :missing_instruction}
        true -> :ok
      end
    end
  end

  defp validate_prompt_fields(_payload), do: :ok

  defp validate_optional_string(nil, _max, _missing_error), do: :ok

  defp validate_optional_string(value, max, missing_error) when is_binary(value) do
    trimmed = String.trim(value)

    cond do
      trimmed == "" and missing_error != :ok ->
        {:error, missing_error}

      byte_size(value) > max ->
        {:error, :payload_too_large}

      true ->
        :ok
    end
  end

  defp validate_optional_string(_value, _max, _missing_error), do: {:error, :invalid_payload}

  defp blank?(value), do: !is_binary(value) or String.trim(value) == ""
end
