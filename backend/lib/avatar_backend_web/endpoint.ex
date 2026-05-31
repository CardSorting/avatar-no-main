defmodule AvatarBackendWeb.Endpoint do
  @moduledoc """
  The single Phoenix endpoint. Hosts the realtime socket at "/socket" and the
  migrated REST routes. Runs on Bandit.
  """
  use Phoenix.Endpoint, otp_app: :avatar_backend

  # Realtime socket. The Firebase ID token is supplied as a connect param by the
  # browser (Phoenix JS client `params`).
  socket "/socket", AvatarBackendWeb.UserSocket,
    websocket: [connect_info: [:peer_data, :x_headers]],
    longpoll: false

  # Security headers and CORS apply to every response (mirrors the previous
  # hand-rolled server). CORS deliberately runs before body parsing so OPTIONS
  # preflights short-circuit, and it skips the Stripe webhook path.
  plug AvatarBackendWeb.Plugs.SecurityHeaders
  plug AvatarBackendWeb.Plugs.Cors

  # Parse JSON bodies while caching the raw bytes so the Stripe webhook can verify
  # its signature against the exact payload.
  plug Plug.Parsers,
    parsers: [:json],
    pass: ["*/*"],
    json_decoder: Jason,
    body_reader: {AvatarBackendWeb.CacheBodyReader, :read_body, []},
    length: 12_000_000

  plug AvatarBackendWeb.Router
end
