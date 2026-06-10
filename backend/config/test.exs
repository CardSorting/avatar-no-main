import Config

config :avatar_backend,
  port: String.to_integer(System.get_env("TEST_PORT") || "4002"),
  api_key: "test-api-key",
  user_id: "test-user",
  subscription_tier: "studio",
  require_idempotency_key: false

config :avatar_backend, AvatarBackendWeb.Endpoint,
  http: [ip: {127, 0, 0, 1}, port: String.to_integer(System.get_env("TEST_PORT") || "4002")],
  secret_key_base: String.duplicate("test_secret_key_base_0123456789abcdef", 2),
  server: false

config :avatar_backend, worker_callback_secret: "test-worker-secret"

config :avatar_backend, AvatarBackend.Batches,
  max_global_concurrency: 100,
  max_per_user_concurrency: 5,
  max_jobs_per_batch: 100,
  store: AvatarBackend.Batches.Store.InMemory,
  cloud_tasks: AvatarBackend.CloudTasks.Inline

config :logger, level: :warning
