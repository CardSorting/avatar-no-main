defmodule AvatarBackendWeb.Endpoint do
  @moduledoc """
  Headless HTTP API endpoint. Runs on Bandit.
  """
  use Phoenix.Endpoint, otp_app: :avatar_backend

  plug AvatarBackendWeb.Plugs.SecurityHeaders

  plug Plug.Parsers,
    parsers: [:json],
    pass: ["*/*"],
    json_decoder: Jason,
    length: 12_000_000

  plug AvatarBackendWeb.Router
end
