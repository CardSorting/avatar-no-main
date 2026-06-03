import Config

config :avatar_backend,
  port: String.to_integer(System.get_env("PORT") || "4000"),
  frontend_origin: System.get_env("FRONTEND_ORIGIN") || "*",
  firebase_project_id:
    System.get_env("FIREBASE_PROJECT_ID") || System.get_env("NEXT_PUBLIC_FIREBASE_PROJECT_ID") ||
      "shopmore-1e34b",
  firebase_api_key:
    System.get_env("FIREBASE_API_KEY") || System.get_env("NEXT_PUBLIC_FIREBASE_API_KEY"),
  verify_firebase_signature: System.get_env("VERIFY_FIREBASE_SIGNATURE", "true") != "false",
  http_timeout_ms: String.to_integer(System.get_env("HTTP_TIMEOUT_MS") || "15000"),
  firebase_service_account_json: System.get_env("FIREBASE_SERVICE_ACCOUNT_JSON"),
  firebase_service_account_path: System.get_env("GOOGLE_APPLICATION_CREDENTIALS"),
  firebase_app_id:
    System.get_env("FIREBASE_APP_ID") || System.get_env("NEXT_PUBLIC_FIREBASE_APP_ID"),
  app_check_enforce: System.get_env("APP_CHECK_ENFORCE", "false") == "true",
  stripe_secret_key: System.get_env("STRIPE_SECRET_KEY"),
  stripe_webhook_secret: System.get_env("STRIPE_WEBHOOK_SECRET"),
  stripe_price_creator: System.get_env("STRIPE_PRICE_CREATOR"),
  stripe_price_studio: System.get_env("STRIPE_PRICE_STUDIO"),
  billing_success_url: System.get_env("BILLING_SUCCESS_URL"),
  billing_cancel_url: System.get_env("BILLING_CANCEL_URL"),
  b2_endpoint: System.get_env("B2_ENDPOINT") || System.get_env("VITE_B2_ENDPOINT"),
  b2_region: System.get_env("B2_REGION") || System.get_env("VITE_B2_REGION"),
  b2_bucket: System.get_env("B2_BUCKET") || System.get_env("VITE_B2_BUCKET"),
  b2_key_id: System.get_env("B2_KEY_ID") || System.get_env("VITE_B2_KEY_ID"),
  b2_app_key: System.get_env("B2_APP_KEY") || System.get_env("VITE_B2_APP_KEY"),
  b2_public_url:
    System.get_env("B2_PUBLIC_URL") || System.get_env("VITE_B2_PUBLIC_URL") ||
      "https://cdn.galx.ai",
  batch_webhook_secret: System.get_env("BATCH_WEBHOOK_SECRET"),
  batch_webhook_timeout_ms:
    String.to_integer(System.get_env("BATCH_WEBHOOK_TIMEOUT_MS") || "10000")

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

# Batch orchestration. Phoenix is the orchestration brain: it owns scheduling,
# concurrency, progress tracking and realtime, while Cloud Tasks owns durable
# execution/retries and Firestore stays the durable source of truth.
config :avatar_backend, AvatarBackend.Batches,
  max_global_concurrency:
    String.to_integer(System.get_env("BATCH_MAX_GLOBAL_CONCURRENCY") || "100"),
  max_per_user_concurrency:
    String.to_integer(System.get_env("BATCH_MAX_PER_USER_CONCURRENCY") || "5"),
  max_jobs_per_batch: String.to_integer(System.get_env("BATCH_MAX_JOBS_PER_BATCH") || "100"),
  max_collection_tiers:
    String.to_integer(System.get_env("BATCH_MAX_COLLECTION_TIERS") || "8"),
  max_edits_per_tier:
    String.to_integer(System.get_env("BATCH_MAX_EDITS_PER_TIER") || "50"),
  tier_batch_limits: %{
    "studio" => %{
      max_jobs_per_batch: 150,
      max_collection_tiers: 12,
      max_edits_per_tier: 75
    }
  },
  store: AvatarBackend.Batches.Store.InMemory,
  cloud_tasks: AvatarBackend.CloudTasks.Inline

# Real Google Cloud Tasks dispatch (used when cloud_tasks is set to the Google
# adapter). The worker URL is the EXTERNAL image worker, never Phoenix.
config :avatar_backend, AvatarBackend.CloudTasks.Google,
  project_id: System.get_env("GCP_PROJECT_ID") || System.get_env("FIREBASE_PROJECT_ID"),
  location: System.get_env("CLOUD_TASKS_LOCATION") || "us-central1",
  queue: System.get_env("CLOUD_TASKS_QUEUE") || "avatar-jobs",
  worker_url: System.get_env("AVATAR_WORKER_URL"),
  callback_base_url: System.get_env("WORKER_CALLBACK_BASE_URL") || "http://localhost:4000"

# Shared secret workers present (Authorization: Bearer <secret>) when reporting
# job results back to Phoenix. Not a user-auth system; just trusted-caller auth.
config :avatar_backend, worker_callback_secret: System.get_env("WORKER_CALLBACK_SECRET")

env_config = "#{config_env()}.exs"

if File.exists?(Path.join(__DIR__, env_config)) do
  import_config env_config
end
