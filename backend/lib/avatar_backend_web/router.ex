defmodule AvatarBackendWeb.Router do
  use Phoenix.Router

  pipeline :json_in do
    plug AvatarBackendWeb.Plugs.JsonContentType
  end

  pipeline :local_user do
    plug AvatarBackendWeb.Plugs.AssignLocalUser
  end

  scope "/", AvatarBackendWeb do
    get "/health", HealthController, :show
  end

  scope "/api", AvatarBackendWeb do
    pipe_through [:json_in, :local_user]

    post "/avatar", AvatarController, :create
    post "/batches/preview", BatchController, :preview
    post "/batches", BatchController, :create
  end

  scope "/api", AvatarBackendWeb do
    pipe_through [:local_user]

    get "/batches/schema", BatchController, :schema
    get "/batches/openapi", BatchController, :openapi
    get "/batches/limits", BatchController, :limits
    get "/batches/:id", BatchController, :show
    delete "/batches/:id", BatchController, :cancel
  end

  scope "/api/internal", AvatarBackendWeb do
    pipe_through [:json_in]

    post "/jobs/:id/started", JobCallbackController, :started
    post "/jobs/:id/completed", JobCallbackController, :completed
    post "/jobs/:id/failed", JobCallbackController, :failed
  end
end
