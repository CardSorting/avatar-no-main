import Config

if config_env() == :prod do
  host = System.get_env("PHX_HOST") || "galx.ai"
  port = String.to_integer(System.get_env("PORT") || "8080")

  config :avatar_backend,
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
    firebase_app_id:
      System.get_env("FIREBASE_APP_ID") || System.get_env("NEXT_PUBLIC_FIREBASE_APP_ID"),
    firebase_service_account_json: System.get_env("FIREBASE_SERVICE_ACCOUNT_JSON"),
    firebase_service_account_path: System.get_env("GOOGLE_APPLICATION_CREDENTIALS"),
    port: port

  config :avatar_backend, AvatarBackendWeb.Endpoint,
    url: [host: host, port: 443, scheme: "https"],
    http: [ip: {0, 0, 0, 0, 0, 0, 0, 0}, port: port],
    secret_key_base:
      System.get_env("SECRET_KEY_BASE") ||
        raise("SECRET_KEY_BASE is required in production. Generate one with `mix phx.gen.secret`."),
    check_origin: [
      "https://#{host}",
      "https://www.#{host}",
      "https://shopmore-1e34b.web.app",
      "https://shopmore-1e34b.firebaseapp.com",
      "//*.run.app"
    ]
end
