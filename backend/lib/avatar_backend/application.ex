defmodule AvatarBackend.Application do
  use Application

  @impl true
  def start(_type, _args) do
    AvatarBackend.ConfigGuard.validate!()

    children =
      [
        {Phoenix.PubSub, name: AvatarBackend.PubSub},
        AvatarBackend.FirebaseAdmin,
        AvatarBackend.LocalCredits,
        AvatarBackend.Idempotency,
        AvatarBackend.RateLimiter,
        AvatarBackend.Gacha.Pulls,
        AvatarBackend.Gacha.Registry,
        AvatarBackend.Gacha.Collector
      ] ++
        batch_store_children() ++
        [
          {Registry, keys: :unique, name: AvatarBackend.Batches.Registry},
          AvatarBackend.Batches.JobQueue,
          AvatarBackend.Batches.Scheduler,
          {DynamicSupervisor,
           name: AvatarBackend.Batches.OrchestratorSupervisor, strategy: :one_for_one},
          AvatarBackend.Batches.Recovery,
          AvatarBackendWeb.Endpoint
        ]

    Supervisor.start_link(children, strategy: :one_for_one, name: AvatarBackend.Supervisor)
  end

  @impl true
  def config_change(changed, _new, removed) do
    AvatarBackendWeb.Endpoint.config_change(changed, removed)
    :ok
  end

  defp batch_store_children do
    store = AvatarBackend.Batches.store_impl()

    if Code.ensure_loaded?(store) and function_exported?(store, :child_spec, 1) do
      [store]
    else
      []
    end
  end
end
