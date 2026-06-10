defmodule AvatarBackendWeb.Router do
  use Phoenix.Router

  pipeline :json_in do
    plug AvatarBackendWeb.Plugs.JsonContentType
  end

  pipeline :api_key_auth do
    plug AvatarBackendWeb.Plugs.ApiKeyAuth
  end

  pipeline :worker_auth do
    plug AvatarBackendWeb.Plugs.WorkerAuth
  end

  scope "/", AvatarBackendWeb do
    get "/health", HealthController, :show
  end

  scope "/api", AvatarBackendWeb do
    pipe_through [:json_in, :api_key_auth]

    post "/avatar", AvatarController, :create
    post "/batches/preview", BatchController, :preview
    post "/batches", BatchController, :create
  end

  scope "/api", AvatarBackendWeb do
    pipe_through [:api_key_auth]

    get "/batches/schema", BatchController, :schema
    get "/batches/openapi", BatchController, :openapi
    get "/batches/limits", BatchController, :limits
    get "/batches/:id", BatchController, :show
    delete "/batches/:id", BatchController, :cancel
  end

  scope "/api/internal", AvatarBackendWeb do
    pipe_through [:worker_auth]

    post "/jobs/:id/started", JobCallbackController, :started
    post "/jobs/:id/completed", JobCallbackController, :completed
    post "/jobs/:id/failed", JobCallbackController, :failed
  end
end
