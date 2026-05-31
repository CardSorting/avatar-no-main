defmodule AvatarBackend.ConfigGuard do
  @moduledoc """
  Logs production security warnings during application startup.
  """
  require Logger

  def validate! do
    origin = Application.fetch_env!(:avatar_backend, :frontend_origin)
    strict? = Application.get_env(:avatar_backend, :strict_production_hardening, false)

    if origin == "*" do
      message = "FRONTEND_ORIGIN is set to '*'. Set an explicit frontend URL in production."
      if strict?, do: raise(message)
      Logger.warning(message)
    end

    if Application.get_env(:avatar_backend, :verify_firebase_signature, true) == false do
      message = "VERIFY_FIREBASE_SIGNATURE is disabled. Do not use this setting in production."
      if strict?, do: raise(message)
      Logger.warning(message)
    end

    unless service_account_configured?() do
      message =
        "No Firebase service account configured. Firestore credit writes will use user ID tokens."

      if strict? do
        raise "Missing Firebase service account. Set GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON."
      end

      Logger.warning(message)
    end

    case Application.get_env(:avatar_backend, :firebase_api_key) do
      value when is_binary(value) and value != "" ->
        :ok

      _ ->
        message = "FIREBASE_API_KEY is missing. Firebase token verification will fail."
        if strict?, do: raise(message)
        Logger.warning(message)
    end

    project_id = Application.get_env(:avatar_backend, :firebase_project_id)

    if strict? and (!is_binary(project_id) or project_id == "") do
      raise "FIREBASE_PROJECT_ID is missing."
    end
  end

  defp service_account_configured? do
    json = Application.get_env(:avatar_backend, :firebase_service_account_json)
    path = Application.get_env(:avatar_backend, :firebase_service_account_path)

    (is_binary(json) and json != "") or (is_binary(path) and path != "")
  end
end
