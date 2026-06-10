import Config

config :avatar_backend,
  strict_production_hardening: true,
  require_idempotency_key: true,
  listen_host: System.get_env("LISTEN_HOST") || "0.0.0.0"

config :avatar_backend, AvatarBackendWeb.Endpoint,
  url: [host: System.get_env("PHX_HOST") || "example.com", scheme: "https", port: 443],
  secret_key_base:
    System.get_env("SECRET_KEY_BASE") ||
      raise("SECRET_KEY_BASE is required in production. Generate one with `mix phx.gen.secret`."),
  server: true

config :avatar_backend, AvatarBackend.Batches,
  store: AvatarBackend.Batches.Store.Firestore,
  cloud_tasks: AvatarBackend.CloudTasks.Google
