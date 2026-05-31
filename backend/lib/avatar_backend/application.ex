defmodule AvatarBackend.Application do
  use Application

  @impl true
  def start(_type, _args) do
    children = [
      {AvatarBackend.Server, port: Application.fetch_env!(:avatar_backend, :port)}
    ]

    Supervisor.start_link(children, strategy: :one_for_one, name: AvatarBackend.Supervisor)
  end
end
