defmodule AvatarBackendWeb.Endpoint do
  @moduledoc """
  HTTP endpoint for the avatar API and LiveView UI. Runs on Bandit.
  """
  use Phoenix.Endpoint, otp_app: :avatar_backend

  @session_options [
    store: :cookie,
    key: "_avatar_backend_key",
    signing_salt: "avatar_lv_signing_salt",
    same_site: "Lax"
  ]

  socket "/live", Phoenix.LiveView.Socket,
    websocket: [connect_info: [:uri, session: @session_options]],
    longpoll: [connect_info: [:uri, session: @session_options]]

  plug Plug.Static,
    at: "/",
    from: :avatar_backend,
    gzip: false,
    only: AvatarBackendWeb.static_paths()

  plug Plug.RequestId
  plug Plug.Telemetry, event_prefix: [:phoenix, :endpoint]

  plug Plug.Parsers,
    parsers: [:json],
    pass: ["*/*"],
    body_reader: {AvatarBackendWeb.Plugs.CacheBodyReader, :read_body, []},
    json_decoder: Jason,
    length: 12_000_000

  plug Plug.MethodOverride
  plug Plug.Head
  plug Plug.Session, @session_options

  plug AvatarBackendWeb.Plugs.SecurityHeaders

  plug AvatarBackendWeb.Router
end
