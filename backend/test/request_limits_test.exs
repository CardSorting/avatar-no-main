defmodule AvatarBackend.RequestLimitsTest do
  use ExUnit.Case, async: true
  alias AvatarBackend.RequestLimits

  test "accepts valid generate payloads" do
    assert :ok =
             RequestLimits.validate_avatar_payload(%{
               "action" => "generate",
               "prompt" => "A neon cyberpunk pilot",
               "model" => "google/nano-banana-2"
             })
  end

  test "rejects unsupported models" do
    assert {:error, :invalid_model} =
             RequestLimits.validate_avatar_payload(%{
               "action" => "generate",
               "prompt" => "hello",
               "model" => "totally/unknown-model"
             })
  end

  test "rejects missing edit fields" do
    assert {:error, :missing_instruction} =
             RequestLimits.validate_avatar_payload(%{
               "action" => "edit",
               "base64Image" => "abc123"
             })
  end

  test "rejects oversized prompts" do
    assert {:error, :payload_too_large} =
             RequestLimits.validate_avatar_payload(%{
               "action" => "generate",
               "prompt" => String.duplicate("a", 4001)
             })
  end
end
