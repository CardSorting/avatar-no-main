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
      live "/collections", CollectionsLive, :index
      live "/collections/*path", CollectionsLive, :index
      live "/marketplace", MarketplaceLive, :index
      live "/marketplace/ending-soon", MarketplaceLive, :ending_soon
      live "/marketplace/recent-sales", MarketplaceLive, :recent_sales
      live "/marketplace/characters/:character_id", MarketplaceLive, :character
      live "/marketplace/characters/:character_id/listings/:auction_id", MarketplaceLive, :listing
      live "/marketplace/my", MarketplaceLive, :my
      live "/marketplace/sell", MarketplaceLive, :sell
      live "/legal/terms", LegalLive, :terms
      live "/legal/privacy", LegalLive, :privacy
      live "/legal/marketplace", LegalLive, :marketplace
    end

    live_session :guest_only, on_mount: [{AvatarBackendWeb.LiveUser, :redirect_if_authenticated}] do
      live "/login", LoginLive, :index
    end

    live_session :authenticated, on_mount: [{AvatarBackendWeb.LiveUser, :require_auth}] do
      live "/forge", ForgeLive, :index
      live "/forge/cases", ForgeLive, :cases
      live "/forge/watchlist", ForgeLive, :watchlist
      live "/forge/collection", ForgeLive, :collection
      live "/forge/credits", ForgeLive, :credits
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

  scope "/", AvatarBackendWeb do
    get "/gacha/characters/:character_id/portrait", GachaController, :portrait
  end

  scope "/api", AvatarBackendWeb do
    get "/gacha/rotation", GachaController, :rotation
    get "/gacha/recent-pulls", GachaController, :recent_pulls
    get "/marketplace", MarketplaceController, :overview
    get "/marketplace/openapi", MarketplaceController, :openapi
    get "/marketplace/browse", MarketplaceController, :browse
    get "/marketplace/discover", MarketplaceController, :discover
    get "/marketplace/recent-sales", MarketplaceController, :recent_sales
    get "/marketplace/characters", MarketplaceController, :index_characters
    get "/marketplace/characters/:character_id", MarketplaceController, :show_character
    get "/marketplace/characters/:character_id/auctions", MarketplaceController, :index_auctions
    get "/marketplace/characters/:character_id/auctions/:auction_id", MarketplaceController, :show_listing
    get "/marketplace/characters/:character_id/price-history", MarketplaceController, :price_history
    get "/credits/bundles", CreditsController, :bundles
  end

  scope "/api", AvatarBackendWeb do
    pipe_through [:firebase_auth]

    get "/batches/schema", BatchController, :schema
    get "/batches/openapi", BatchController, :openapi
    get "/batches/limits", BatchController, :limits
    get "/batches/:id", BatchController, :show
    delete "/batches/:id", BatchController, :cancel

    get "/marketplace/my-auctions", MarketplaceController, :my_auctions
    get "/marketplace/my-bids", MarketplaceController, :my_bids
    get "/marketplace/my-purchases", MarketplaceController, :my_purchases
    get "/marketplace/my-sales", MarketplaceController, :my_sales
    get "/marketplace/my-saved", MarketplaceController, :my_saved
    get "/marketplace/collection", MarketplaceController, :collection
    get "/marketplace/sellable", MarketplaceController, :sellable
    post "/marketplace/auctions", MarketplaceController, :create_auction
    post "/marketplace/characters/:character_id/auctions/:auction_id/bids", MarketplaceController, :place_bid
    post "/marketplace/characters/:character_id/auctions/:auction_id/saved", MarketplaceController, :toggle_saved
    delete "/marketplace/characters/:character_id/auctions/:auction_id", MarketplaceController, :cancel_auction
    post "/marketplace/characters/:character_id/auctions/:auction_id/settle", MarketplaceController, :settle_auction

    get "/gacha/pity", GachaController, :pity
    get "/gacha/welfare", GachaController, :welfare
    get "/gacha/watchlist", GachaController, :watchlist
    post "/gacha/watchlist/acknowledge", GachaController, :acknowledge_notifications
    post "/gacha/watchlist/:character_id/toggle", GachaController, :toggle_watch

    post "/credits/checkout", CreditsController, :checkout
  end

  scope "/api/internal", AvatarBackendWeb do
    post "/credits/stripe", CreditsController, :stripe_webhook
  end

  scope "/api/internal", AvatarBackendWeb do
    pipe_through [:json_in]

    post "/jobs/:id/started", JobCallbackController, :started
    post "/jobs/:id/completed", JobCallbackController, :completed
    post "/jobs/:id/failed", JobCallbackController, :failed
  end
end
