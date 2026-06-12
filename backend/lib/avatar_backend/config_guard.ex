defmodule AvatarBackend.ConfigGuard do
  @moduledoc """
  Validates required production configuration during application startup.
  """
  require Logger

  def validate! do
    strict? = Application.get_env(:avatar_backend, :strict_production_hardening, false)

    validate_openrouter!(strict?)
    validate_firebase_web_auth!(strict?)
    validate_firebase_ledger!(strict?)
    validate_stripe_checkout!(strict?)
    :ok
  end

  defp validate_firebase_web_auth!(strict?) do
    if AvatarBackend.FirebaseConfig.configured?() do
      :ok
    else
      message =
        "Firebase web auth is not fully configured (apiKey, authDomain, projectId, appId). Google sign-in will not work."

      if strict?, do: raise(message), else: Logger.warning(message)
    end
  end

  defp validate_openrouter!(strict?) do
    unless openrouter_configured?() do
      message = "OPENROUTER_API_KEY is missing. Avatar generation will fail."

      if strict? do
        raise message
      else
        Logger.warning(message)
      end
    end
  end

  defp validate_firebase_ledger!(strict?) do
    if ledger_store_firestore?() do
      cond do
        missing_project_id?() ->
          message =
            "Firebase project id is required when the Firestore ledger store is enabled."

          if strict?, do: raise(message), else: Logger.warning(message)

        not firebase_service_account_configured?() ->
          message =
            "Firebase service account credentials are required for the Firestore ledger store."

          if strict?, do: raise(message), else: Logger.warning(message)

        true ->
          :ok
      end
    end
  end

  defp validate_stripe_checkout!(strict?) do
    if AvatarBackend.Payments.Stripe.configured?() do
      :ok
    else
      message =
        "Stripe is not configured (STRIPE_SECRET_KEY). Credit bundle checkout will be unavailable."

      if strict?, do: raise(message), else: Logger.warning(message)
    end
  end

  defp openrouter_configured? do
    case System.get_env("OPENROUTER_API_KEY") do
      value when is_binary(value) and value != "" -> true
      _ -> false
    end
  end

  defp ledger_store_firestore? do
    Application.get_env(:avatar_backend, AvatarBackend.Ledger, [])
    |> Keyword.get(:store) == AvatarBackend.Ledger.Store.Firestore
  end

  defp missing_project_id? do
    case Application.get_env(:avatar_backend, :firebase_project_id) do
      value when is_binary(value) and value != "" -> false
      _ -> true
    end
  end

  defp firebase_service_account_configured? do
    json = Application.get_env(:avatar_backend, :firebase_service_account_json)
    path = Application.get_env(:avatar_backend, :firebase_service_account_path)

    (is_binary(json) and json != "") or
      (is_binary(path) and path != "" and File.exists?(path)) or cloud_run?()
  end

  defp cloud_run? do
    System.get_env("K_SERVICE") not in [nil, ""]
  end
end
