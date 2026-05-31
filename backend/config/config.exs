import Config

config :avatar_backend,
  port: String.to_integer(System.get_env("PORT") || "4000"),
  frontend_origin: System.get_env("FRONTEND_ORIGIN") || "*",
  firebase_project_id: System.get_env("FIREBASE_PROJECT_ID") || System.get_env("NEXT_PUBLIC_FIREBASE_PROJECT_ID") || "shopmore-1e34b",
  firebase_api_key: System.get_env("FIREBASE_API_KEY") || System.get_env("NEXT_PUBLIC_FIREBASE_API_KEY"),
  verify_firebase_signature: System.get_env("VERIFY_FIREBASE_SIGNATURE", "true") != "false",
  http_timeout_ms: String.to_integer(System.get_env("HTTP_TIMEOUT_MS") || "15000"),
  firebase_service_account_json: System.get_env("FIREBASE_SERVICE_ACCOUNT_JSON"),
  firebase_service_account_path: System.get_env("GOOGLE_APPLICATION_CREDENTIALS"),
  firebase_app_id: System.get_env("FIREBASE_APP_ID") || System.get_env("NEXT_PUBLIC_FIREBASE_APP_ID"),
  app_check_enforce: System.get_env("APP_CHECK_ENFORCE", "false") == "true",
  stripe_secret_key: System.get_env("STRIPE_SECRET_KEY"),
  stripe_webhook_secret: System.get_env("STRIPE_WEBHOOK_SECRET"),
  stripe_price_creator: System.get_env("STRIPE_PRICE_CREATOR"),
  stripe_price_studio: System.get_env("STRIPE_PRICE_STUDIO"),
  billing_success_url: System.get_env("BILLING_SUCCESS_URL"),
  billing_cancel_url: System.get_env("BILLING_CANCEL_URL")

# Phoenix endpoint: hosts both the migrated REST routes and the realtime socket.
# Firebase remains the source of truth for auth; no Phoenix sessions are used.
listen_ip =
  case (System.get_env("LISTEN_HOST") || "0.0.0.0") |> to_charlist() |> :inet.parse_address() do
    {:ok, ip} -> ip
    _ -> {0, 0, 0, 0}
  end

# Restrict websocket origins to the configured frontend (mirrors CORS). "*" disables
# the check for local development; an explicit origin enforces it.
check_origin =
  case System.get_env("FRONTEND_ORIGIN") do
    nil -> true
    "*" -> false
    origin -> [origin]
  end

config :avatar_backend, AvatarBackendWeb.Endpoint,
  http: [ip: listen_ip, port: String.to_integer(System.get_env("PORT") || "4000")],
  adapter: Bandit.PhoenixAdapter,
  render_errors: [formats: [json: AvatarBackendWeb.ErrorJSON], layout: false],
  pubsub_server: AvatarBackend.PubSub,
  secret_key_base:
    System.get_env("SECRET_KEY_BASE") ||
      "dev_only_secret_key_base_change_me_in_production_0123456789abcdef0123456789",
  check_origin: check_origin,
  server: true

config :phoenix, :json_library, Jason

env_config = "#{config_env()}.exs"

if File.exists?(Path.join(__DIR__, env_config)) do
  import_config env_config
end
