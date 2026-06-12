import Config

gacha_data_dir = Path.expand("tmp/gacha", Path.dirname(__DIR__))
ledger_data_dir = Path.expand("tmp/ledger", Path.dirname(__DIR__))

config :avatar_backend,
  gacha_rotation_per_cycle: 3,
  gacha_rotation_duration_seconds:
    String.to_integer(System.get_env("GACHA_ROTATION_DURATION_SECONDS") || "86400"),
  gacha_tier_weights: %{"ur" => 100, "ssr" => 400, "sr" => 1_500, "r" => 8_000},
  gacha_featured_rate_up: 2.0,
  gacha_pity: %{hard_ssr: 90, hard_ur: 200, soft_ssr_start: 75, soft_ur_start: 180},
  gacha_spark: %{threshold: 10, guarantee_tier: "ssr"},
  gacha_sr_floor: %{threshold: 10, guarantee_tier: "sr"},
  gacha_spotlight_rate_up: 1.75,
  gacha_spotlight_pity_anchor: 0.5,
  gacha_novelty_boost: 1.2,
  gacha_character_completion_boost: 1.25,
  gacha_category_roster_boost: 1.15,
  gacha_duplicate_dampening: 0.85,
  gacha_signature_chase_boost: 1.4,
  gacha_ascension_chase_boost: 1.25,
  gacha_drought: %{threshold: 20, sr_multiplier: 2.5, ssr_multiplier: 1.3},
  gacha_data_dir: System.get_env("GACHA_DATA_DIR") || gacha_data_dir,
  ledger_data_dir: System.get_env("LEDGER_DATA_DIR") || ledger_data_dir,
  initial_credits: 1_000_000,
  credits_limit: 1_000_000,
  port: String.to_integer(System.get_env("PORT") || "4000"),
  subscription_tier: System.get_env("AVATAR_SUBSCRIPTION_TIER") || "studio",
  credits_impl: AvatarBackend.LedgerCredits,
  http_timeout_ms: String.to_integer(System.get_env("HTTP_TIMEOUT_MS") || "15000"),
  firebase_project_id:
    System.get_env("FIREBASE_PROJECT_ID") || System.get_env("NEXT_PUBLIC_FIREBASE_PROJECT_ID") ||
      System.get_env("GCP_PROJECT_ID"),
  firebase_api_key:
    System.get_env("FIREBASE_API_KEY") || System.get_env("NEXT_PUBLIC_FIREBASE_API_KEY"),
  firebase_auth_domain:
    System.get_env("FIREBASE_AUTH_DOMAIN") || System.get_env("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN"),
  firebase_storage_bucket:
    System.get_env("FIREBASE_STORAGE_BUCKET") ||
      System.get_env("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET"),
  firebase_messaging_sender_id:
    System.get_env("FIREBASE_MESSAGING_SENDER_ID") ||
      System.get_env("NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID"),
  firebase_app_id: System.get_env("FIREBASE_APP_ID") || System.get_env("NEXT_PUBLIC_FIREBASE_APP_ID"),
  verify_firebase_signature: System.get_env("VERIFY_FIREBASE_SIGNATURE", "true") != "false",
  firebase_service_account_json: System.get_env("FIREBASE_SERVICE_ACCOUNT_JSON"),
  firebase_service_account_path: System.get_env("GOOGLE_APPLICATION_CREDENTIALS"),
  batch_webhook_secret: System.get_env("BATCH_WEBHOOK_SECRET"),
  batch_webhook_timeout_ms:
    String.to_integer(System.get_env("BATCH_WEBHOOK_TIMEOUT_MS") || "10000"),
  stripe_secret_key: System.get_env("STRIPE_SECRET_KEY"),
  stripe_webhook_secret: System.get_env("STRIPE_WEBHOOK_SECRET"),
  stripe_checkout_success_url: System.get_env("STRIPE_CHECKOUT_SUCCESS_URL"),
  stripe_checkout_cancel_url: System.get_env("STRIPE_CHECKOUT_CANCEL_URL"),
  credit_bundles: [
    %{
      id: "top_off_10k",
      name: "10K Credit Top-Off",
      description: "Add 10,000 credits for marketplace bids and forge pulls.",
      credits: 10_000,
      price_cents: 499,
      currency: "usd",
      stripe_price_id: System.get_env("STRIPE_PRICE_TOP_OFF_10K")
    },
    %{
      id: "top_off_50k",
      name: "50K Credit Top-Off",
      description: "Add 50,000 credits — best value for active traders.",
      credits: 50_000,
      price_cents: 1_999,
      currency: "usd",
      stripe_price_id: System.get_env("STRIPE_PRICE_TOP_OFF_50K")
    },
    %{
      id: "top_off_200k",
      name: "200K Credit Top-Off",
      description: "Add 200,000 credits for power collectors.",
      credits: 200_000,
      price_cents: 6_999,
      currency: "usd",
      stripe_price_id: System.get_env("STRIPE_PRICE_TOP_OFF_200K")
    }
  ]

listen_ip =
  case (System.get_env("LISTEN_HOST") || "0.0.0.0") |> to_charlist() |> :inet.parse_address() do
    {:ok, ip} -> ip
    _ -> {0, 0, 0, 0}
  end

config :avatar_backend, AvatarBackendWeb.Endpoint,
  http: [ip: listen_ip, port: String.to_integer(System.get_env("PORT") || "4000")],
  adapter: Bandit.PhoenixAdapter,
  render_errors: [formats: [json: AvatarBackendWeb.ErrorJSON], layout: false],
  pubsub_server: AvatarBackend.PubSub,
  secret_key_base:
    System.get_env("SECRET_KEY_BASE") ||
      "dev_only_secret_key_base_change_me_in_production_0123456789abcdef0123456789",
  live_view: [signing_salt: "avatar_lv_signing_salt"],
  server: true

config :phoenix, :json_library, Jason

config :phoenix, :filter_parameters, ["password", "secret", "referenceImage", "image"]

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
  store: AvatarBackend.Batches.Store.InMemory

config :avatar_backend, AvatarBackend.Ledger,
  store: AvatarBackend.Ledger.Store.File

config :avatar_backend, AvatarBackend.Marketplace,
  store: AvatarBackend.Marketplace.Store.InMemory

config :avatar_backend,
  marketplace_bid_increment: 1,
  marketplace_auction_duration_seconds: 7 * 24 * 3600

env_config = "#{config_env()}.exs"

if File.exists?(Path.join(__DIR__, env_config)) do
  import_config env_config
end
