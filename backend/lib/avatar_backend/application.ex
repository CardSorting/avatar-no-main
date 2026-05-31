defmodule AvatarBackend.Application do
  use Application

  @impl true
  def start(_type, _args) do
    AvatarBackend.ConfigGuard.validate!()

    children = [
      {Phoenix.PubSub, name: AvatarBackend.PubSub},
      AvatarBackend.FirebaseAdmin,
      AvatarBackend.Idempotency,
      AvatarBackend.RateLimiter,
      AvatarBackend.Billing,
      AvatarBackendWeb.Endpoint
    ]

    Supervisor.start_link(children, strategy: :one_for_one, name: AvatarBackend.Supervisor)
  end

  @impl true
  def config_change(changed, _new, removed) do
    AvatarBackendWeb.Endpoint.config_change(changed, removed)
    :ok
  end
end
