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

  scope "/", AvatarBackendWeb do
    get "/health", HealthController, :show
  end

  scope "/api", AvatarBackendWeb do
    pipe_through [:json_in, :app_check, :firebase_auth]

    post "/avatar", AvatarController, :create
    post "/billing/checkout", BillingController, :checkout
  end

  scope "/api", AvatarBackendWeb do
    # Stripe webhook: no CORS, no App Check, no Firebase auth. Authenticity is
    # established by the Stripe signature over the raw body.
    post "/billing/webhook", BillingController, :webhook
  end
end
