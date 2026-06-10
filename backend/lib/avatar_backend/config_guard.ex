defmodule AvatarBackend.ConfigGuard do
  @moduledoc """
  Logs production warnings during application startup.
  """
  require Logger

  def validate! do
    strict? = Application.get_env(:avatar_backend, :strict_production_hardening, false)

    unless openrouter_configured?() do
      message = "OPENROUTER_API_KEY is missing. Avatar generation will fail."

      if strict? do
        raise message
      else
        Logger.warning(message)
      end
    end
  end

  defp openrouter_configured? do
    case System.get_env("OPENROUTER_API_KEY") do
      value when is_binary(value) and value != "" -> true
      _ -> false
    end
  end
end
