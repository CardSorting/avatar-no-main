import Config

config :avatar_backend,
  port: String.to_integer(System.get_env("TEST_PORT") || "4002"),
  firebase_project_id: "shopmore-1e34b",
  firebase_api_key: "test-api-key",
  verify_firebase_signature: false,
  require_browser_origin: false,
  require_idempotency_key: false,
  # Injection points so tests don't hit Firebase / Firestore over the network.
  firebase_token_verifier: AvatarBackend.Test.StubTokenVerifier,
  authz_impl: AvatarBackend.Test.StubAuthz

# The endpoint is started by the test supervision tree but should not bind a
# port; ChannelTest/ConnTest drive it in-process.
config :avatar_backend, AvatarBackendWeb.Endpoint,
  http: [ip: {127, 0, 0, 1}, port: String.to_integer(System.get_env("TEST_PORT") || "4002")],
  secret_key_base: String.duplicate("test_secret_key_base_0123456789abcdef", 2),
  check_origin: false,
  server: false

config :avatar_backend, worker_callback_secret: "test-worker-secret"

config :avatar_backend, AvatarBackend.Batches,
  max_global_concurrency: 100,
  max_per_user_concurrency: 5,
  max_jobs_per_batch: 100,
  store: AvatarBackend.Batches.Store.InMemory,
  cloud_tasks: AvatarBackend.CloudTasks.Inline

config :logger, level: :warning
