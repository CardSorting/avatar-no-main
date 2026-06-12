defmodule AvatarBackendWeb.LoginLive do
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents
  import AvatarBackendWeb.LoginComponents

  alias AvatarBackend.FirebaseConfig

  @impl true
  def mount(_params, _session, socket) do
    configured? = FirebaseConfig.configured?()

    {:ok,
     assign(socket,
       page_title: "Sign in · Galx",
       firebase_config: if(configured?, do: FirebaseConfig.client_config(), else: %{}),
       auth_error: if(configured?, do: nil, else: server_config_error()),
       auth_ready: not configured?,
       busy: false,
       auth_status: if(configured?, do: "Preparing Google sign-in…", else: nil)
     )}
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="landing-page login-page">
      <div class="landing-bg-radial"></div>
      <div class="landing-bg-grid"></div>

      <.landing_header authenticated={false} context={:login} />

      <section class="login-main landing-shell" aria-labelledby="login-heading">
        <div
          class="login-card"
          id="firebase-auth-root"
          phx-hook="FirebaseAuth"
          data-config={Jason.encode!(@firebase_config)}
        >
          <a href="/" class="login-brand" aria-label="Galx home">
            <.galx_logo show_tagline />
          </a>

          <h1 id="login-heading" class="login-title">Sign in to Galx</h1>
          <p class="login-lead">
            Use your Google account — the same email you use for Gmail. No separate Galx password to create or remember.
          </p>

          <.login_steps />

          <div
            id="login-status"
            class="login-status"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            <p :if={@auth_status && !@auth_error} class="login-status-text">{@auth_status}</p>
          </div>

          <p :if={@auth_error} class="login-error" role="alert">
            {@auth_error}
            <span :if={@auth_ready and not @busy} class="login-error-hint">Tap the button below to try again.</span>
          </p>

          <div class="login-actions">
            <button
              type="button"
              id="google-sign-in"
              class={[
                "login-google-btn",
                (@busy or not @auth_ready or @firebase_config == %{}) && "is-busy"
              ]}
              disabled={@busy or not @auth_ready or @firebase_config == %{}}
              aria-busy={@busy}
              aria-describedby="login-google-help"
            >
              <span class="login-google-btn-inner">
                <span class="login-google-spinner" aria-hidden="true"></span>
                <.google_icon />
                <span class="login-google-label">{google_button_label(assigns)}</span>
              </span>
            </button>
            <p id="login-google-help" class="login-google-help">
              Opens a secure Google sign-in window. If nothing appears, allow pop-ups for this site or try again.
            </p>
          </div>

          <p class="login-trust">
            <span class="login-trust-icon" aria-hidden="true">🔒</span>
            We only verify who you are through Google. See our
            <a href={~p"/legal/privacy"}>Privacy policy</a>
            for how we handle account data.
          </p>

          <nav class="login-secondary-nav" aria-label="Continue without signing in">
            <a href={~p"/collections"} class="login-browse-link">Browse collections without signing in</a>
            <span class="login-secondary-divider" aria-hidden="true">·</span>
            <a href={~p"/marketplace"} class="login-browse-link">View marketplace</a>
          </nav>

          <p class="login-legal-links">
            By signing in you agree to our
            <a href={~p"/legal/terms"}>Terms</a>
            and
            <a href={~p"/legal/privacy"}>Privacy policy</a>.
          </p>
        </div>
      </section>

      <.landing_footer authenticated={false} context={:minimal} />
    </div>
    """
  end

  @impl true
  def handle_event("auth_ready", _params, socket) do
    {:noreply,
     assign(socket,
       auth_ready: true,
       auth_status: nil,
       auth_error: nil
     )}
  end

  @impl true
  def handle_event("auth_error", %{"message" => message}, socket) do
    {:noreply,
     assign(socket,
       auth_error: message,
       auth_status: nil,
       busy: false
     )}
  end

  @impl true
  def handle_event("auth_busy", %{"busy" => busy}, socket) do
    busy? = busy == "true"

    {:noreply,
     assign(socket,
       busy: busy?,
       auth_status: if(busy?, do: "Waiting for Google…", else: nil),
       auth_error: if(busy?, do: nil, else: socket.assigns.auth_error)
     )}
  end

  @impl true
  def handle_event("auth_redirecting", _params, socket) do
    {:noreply,
     assign(socket,
       busy: true,
       auth_status: "Redirecting to Google…",
       auth_error: nil
     )}
  end

  defp google_button_label(%{busy: true}), do: "Signing in…"
  defp google_button_label(%{auth_ready: false}), do: "Loading sign-in…"
  defp google_button_label(_), do: "Sign in with Google"

  defp server_config_error do
    "Sign-in is temporarily unavailable. Please try again later or contact support if this continues."
  end
end
