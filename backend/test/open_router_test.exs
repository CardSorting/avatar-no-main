defmodule AvatarBackend.OpenRouterTest do
  use ExUnit.Case, async: true

  test "validates generate requests before calling OpenRouter" do
    assert AvatarBackend.OpenRouter.handle_avatar(%{"action" => "generate"}) ==
             {:error, "Prompt is required"}
  end

  test "validates edit requests before calling OpenRouter" do
    assert AvatarBackend.OpenRouter.handle_avatar(%{"action" => "edit", "base64Image" => "x"}) ==
             {:error, "base64Image and instruction are required"}
  end

  test "rejects unsupported actions" do
    assert AvatarBackend.OpenRouter.handle_avatar(%{"action" => "unknown"}) ==
             {:error, :invalid_action}
  end
end
