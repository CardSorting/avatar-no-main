defmodule AvatarBackendWeb.Router do
  use Phoenix.Router

  # Security headers and CORS are applied at the endpoint level so they cover
  # OPTIONS preflights and unmatched routes too.

  pipeline :json_in do
    plug AvatarBackendWeb.Plugs.JsonContentType
  end

  pipeline :app_check do
    plug AvatarBackendWeb.Plugs.AppCheck
  end

  pipeline :firebase_auth do
    plug AvatarBackendWeb.Plugs.FirebaseAuth
  end

  pipeline :worker_auth do
    plug AvatarBackendWeb.Plugs.WorkerAuth
  end

  scope "/", AvatarBackendWeb do
    get "/health", HealthController, :show
  end

  scope "/api", AvatarBackendWeb do
    pipe_through [:json_in, :app_check, :firebase_auth]

    post "/avatar", AvatarController, :create
    post "/billing/checkout", BillingController, :checkout
    post "/batches/preview", BatchController, :preview
    post "/batches", BatchController, :create
  end

  scope "/api", AvatarBackendWeb do
    # Browser reads/cancels — authenticated, but no request body to type-check.
    pipe_through [:app_check, :firebase_auth]

    get "/batches/schema", BatchController, :schema
    get "/batches/openapi", BatchController, :openapi
    get "/batches/limits", BatchController, :limits
    get "/batches/:id", BatchController, :show
    delete "/batches/:id", BatchController, :cancel
  end

  scope "/api/internal", AvatarBackendWeb do
    # Worker → Phoenix callbacks. Trusted-caller auth via shared secret; no
    # Firebase/App Check/CORS (server-to-server).
    pipe_through [:worker_auth]

    post "/jobs/:id/started", JobCallbackController, :started
    post "/jobs/:id/completed", JobCallbackController, :completed
    post "/jobs/:id/failed", JobCallbackController, :failed
  end

  scope "/api", AvatarBackendWeb do
    # Stripe webhook: no CORS, no App Check, no Firebase auth. Authenticity is
    # established by the Stripe signature over the raw body.
    post "/billing/webhook", BillingController, :webhook
  end
end
