defmodule AvatarBackendWeb.Router do
  use AvatarBackendWeb, :router

  pipeline :browser do
    plug :accepts, ["html"]
    plug :fetch_session
    plug :fetch_live_flash
    plug :put_root_layout, html: {AvatarBackendWeb.Layouts, :root}
    plug :protect_from_forgery
    plug AvatarBackendWeb.Plugs.FetchSessionUser
  end

  pipeline :json_in do
    plug AvatarBackendWeb.Plugs.JsonContentType
  end

  pipeline :firebase_auth do
    plug AvatarBackendWeb.Plugs.FirebaseAuth
  end

  scope "/", AvatarBackendWeb do
    pipe_through :browser

    live_session :public, on_mount: [{AvatarBackendWeb.LiveUser, :default}] do
      live "/", LandingLive, :index
    end

    live_session :guest_only, on_mount: [{AvatarBackendWeb.LiveUser, :redirect_if_authenticated}] do
      live "/login", LoginLive, :index
    end

    live_session :authenticated, on_mount: [{AvatarBackendWeb.LiveUser, :require_auth}] do
      live "/forge", ForgeLive, :index
      live "/batches/:id", BatchLive, :show
    end

    post "/auth/session", AuthController, :create
    delete "/auth/session", AuthController, :delete
  end

  scope "/", AvatarBackendWeb do
    get "/health", HealthController, :show
  end

  scope "/api", AvatarBackendWeb do
    pipe_through [:json_in, :firebase_auth]

    post "/avatar", AvatarController, :create
    post "/batches/preview", BatchController, :preview
    post "/batches", BatchController, :create
  end

  scope "/api", AvatarBackendWeb do
    pipe_through [:firebase_auth]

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
