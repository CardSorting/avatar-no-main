import Config

config :avatar_backend,
  gacha_registry_path:
    Path.join(
      System.tmp_dir!(),
      "avatar_gacha_test_registry_#{System.system_time(:millisecond)}.json"
    ),
  port: String.to_integer(System.get_env("TEST_PORT") || "4002"),
  user_id: "test-user",
  subscription_tier: "studio",
  require_idempotency_key: false,
  job_queue_manual_mode: true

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

config :logger, level: :warning
