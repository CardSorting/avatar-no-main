import Config

config :avatar_backend,
  port: String.to_integer(System.get_env("PORT") || "4000"),
  frontend_origin: System.get_env("FRONTEND_ORIGIN") || "*"

env_config = "#{config_env()}.exs"

if File.exists?(Path.join(__DIR__, env_config)) do
  import_config env_config
end
