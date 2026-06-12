import Config

config :avatar_backend,
  gacha_registry_path:
    Path.join(
      System.tmp_dir!(),
      "avatar_gacha_test_registry_#{System.system_time(:millisecond)}.json"
    ),
  gacha_stock_path:
    Path.join(
      System.tmp_dir!(),
      "avatar_gacha_test_stock_#{System.system_time(:millisecond)}.json"
    ),
  gacha_pity_path:
    Path.join(
      System.tmp_dir!(),
      "avatar_gacha_test_pity_#{System.system_time(:millisecond)}.json"
    ),
  gacha_spark_path:
    Path.join(
      System.tmp_dir!(),
      "avatar_gacha_test_spark_#{System.system_time(:millisecond)}.json"
    ),
  gacha_sr_floor_path:
    Path.join(
      System.tmp_dir!(),
      "avatar_gacha_test_sr_floor_#{System.system_time(:millisecond)}.json"
    ),
  ledger_path:
    Path.join(
      System.tmp_dir!(),
      "avatar_ledger_test_journal_#{System.system_time(:millisecond)}.jsonl"
    ),
  initial_credits: 1_000,
  credits_limit: 1_000,
  port: String.to_integer(System.get_env("TEST_PORT") || "4002"),
  firebase_project_id: "shopmore-1e34b",
  firebase_api_key: "test-firebase-api-key",
  verify_firebase_signature: false,
  subscription_tier: "studio",
  require_idempotency_key: false,
  job_queue_manual_mode: true,
  allow_legacy_auth_sessions: true,
  login_bootstrap_timeout_ms: 50

config :avatar_backend, AvatarBackendWeb.Endpoint,
  http: [ip: {127, 0, 0, 1}, port: String.to_integer(System.get_env("TEST_PORT") || "4002")],
  secret_key_base: String.duplicate("test_secret_key_base_0123456789abcdef", 2),
  live_view: [signing_salt: "test_lv_signing_salt"],
  server: false

config :avatar_backend, AvatarBackend.Batches,
  max_global_concurrency: 100,
  max_per_user_concurrency: 5,
  max_jobs_per_batch: 100,
  store: AvatarBackend.Batches.Store.InMemory

config :avatar_backend, AvatarBackend.Ledger,
  store: AvatarBackend.Ledger.Store.File

config :avatar_backend, AvatarBackend.Marketplace,
  store: AvatarBackend.Marketplace.Store.InMemory

config :avatar_backend, :marketplace_auto_settle, false

config :avatar_backend, :gacha_booster_case, %{
  boxes_per_case: 1,
  packs_per_box: 1,
  cards_per_pack: 254
}

config :avatar_backend, :gacha_skip_stock_persist, true

config :avatar_backend, :gacha_rotation_duration_seconds, 60

config :avatar_backend, :gacha_pity, %{
  hard_ssr: 10,
  hard_ur: 20,
  soft_ssr_start: 8,
  soft_ur_start: 18
}

config :avatar_backend, :gacha_spark, %{threshold: 5, guarantee_tier: "ssr"}

config :avatar_backend, :gacha_sr_floor, %{threshold: 5, guarantee_tier: "sr"}

config :avatar_backend, :gacha_drought, %{
  threshold: 8,
  sr_multiplier: 2.5,
  ssr_multiplier: 1.3
}

config :avatar_backend,
  marketplace_auction_duration_seconds: 3600

config :logger, level: :warning
