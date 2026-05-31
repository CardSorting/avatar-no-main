import Config

config :avatar_backend,
  port: String.to_integer(System.get_env("TEST_PORT") || "4001")
