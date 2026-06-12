defmodule AvatarBackendWeb.LoginLive do
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents

  alias AvatarBackend.FirebaseConfig

  @impl true
  def mount(_params, _session, socket) do
    if FirebaseConfig.configured?() do
      {:ok,
       assign(socket,
         page_title: "Sign in · Galx",
         firebase_config: FirebaseConfig.client_config(),
         auth_error: nil,
         busy: false
       )}
    else
      {:ok,
       assign(socket,
         page_title: "Sign in · Galx",
         firebase_config: %{},
         auth_error: "Firebase is not configured on the server.",
         busy: false
       )}
    end
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="landing-page login-page">
      <div class="landing-bg-radial"></div>
      <div class="landing-bg-grid"></div>

      <.landing_header authenticated={false} />

      <section class="login-main landing-shell">
        <div
          class="login-card"
          id="firebase-auth-root"
          phx-hook="FirebaseAuth"
          data-config={Jason.encode!(@firebase_config)}
        >
          <p class="landing-section-kicker">🔐 SIGN IN</p>
          <h1 class="landing-section-title">Welcome back</h1>
          <p class="landing-section-copy">
            Sign in with Google to open packs, collect avatars, and trade on the marketplace.
          </p>

          <p :if={@auth_error} class="login-error" role="alert">{@auth_error}</p>

          <div class="login-actions">
            <button
              type="button"
              id="google-sign-in"
              class="landing-btn-primary login-google-btn"
              disabled={@busy or @firebase_config == %{}}
            >
              {if @busy, do: "Signing in…", else: "Continue with Google"}
            </button>
          </div>

          <p class="login-legal-links">
            <a href={~p"/legal/terms"}>Terms</a>
            ·
            <a href={~p"/legal/privacy"}>Privacy</a>
          </p>
        </div>
      </section>

      <.landing_footer authenticated={false} />
    </div>
    """
  end

  @impl true
  def handle_event("auth_error", %{"message" => message}, socket) do
    {:noreply, assign(socket, auth_error: message, busy: false)}
  end

  @impl true
  def handle_event("auth_busy", %{"busy" => busy}, socket) do
    {:noreply, assign(socket, busy: busy == "true")}
  end
end
