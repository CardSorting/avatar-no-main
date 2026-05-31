import Config

frontend_origin = System.get_env("FRONTEND_ORIGIN") || "https://your-frontend.example"

config :avatar_backend,
  frontend_origin: frontend_origin,
  verify_firebase_signature: true,
  strict_production_hardening: true,
  require_browser_origin: true,
  require_idempotency_key: true,
  listen_host: System.get_env("LISTEN_HOST") || "0.0.0.0",
  app_check_enforce: System.get_env("APP_CHECK_ENFORCE", "true") == "true"

# In production, require a real signing secret and lock socket origins to the
# configured frontend (wss). SECRET_KEY_BASE must be set (generate with
# `mix phx.gen.secret`).
config :avatar_backend, AvatarBackendWeb.Endpoint,
  url: [host: System.get_env("PHX_HOST") || "example.com", scheme: "https", port: 443],
  secret_key_base:
    System.get_env("SECRET_KEY_BASE") ||
      raise("SECRET_KEY_BASE is required in production. Generate one with `mix phx.gen.secret`."),
  check_origin: [frontend_origin],
  server: true

# In production, persist batch/job state to Firestore and dispatch real Cloud Tasks.
config :avatar_backend, AvatarBackend.Batches,
  store: AvatarBackend.Batches.Store.Firestore,
  cloud_tasks: AvatarBackend.CloudTasks.Google
