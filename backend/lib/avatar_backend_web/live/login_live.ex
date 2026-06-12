defmodule AvatarBackendWeb.LoginLive do
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents
  import AvatarBackendWeb.LoginComponents

  alias AvatarBackend.FirebaseConfig
  alias AvatarBackendWeb.AuthReturnTo

  @bootstrap_timeout_ms 12_000

  defp bootstrap_timeout_ms do
    Application.get_env(:avatar_backend, :login_bootstrap_timeout_ms, @bootstrap_timeout_ms)
  end

  @impl true
  def mount(_params, _session, socket) do
    configured? = FirebaseConfig.configured?()

    socket =
      assign(socket,
        page_title: "Sign in · Galx",
        firebase_config: if(configured?, do: FirebaseConfig.client_config(), else: %{}),
        auth_error: if(configured?, do: nil, else: server_config_error()),
        auth_ready: not configured?,
        busy: false,
        auth_status: if(configured?, do: "Preparing Google sign-in…", else: nil),
        return_to: AuthReturnTo.sanitize(nil)
      )

    if connected?(socket) and configured? do
      Process.send_after(self(), :auth_bootstrap_timeout, bootstrap_timeout_ms())
    end

    {:ok, socket}
  end

  @impl true
  def handle_params(params, _uri, socket) do
    explicit? = Map.has_key?(params, "return_to")
    return_to = AuthReturnTo.sanitize(params["return_to"])

    {:noreply,
     socket
     |> assign(:return_to, return_to)
     |> assign(:return_to_explicit?, explicit?)
     |> assign(:page_title, page_title(return_to, explicit?))
     |> assign(:login_headline, login_headline(return_to, explicit?))
     |> assign(:login_context, login_context(return_to, explicit?))}
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="landing-page login-page">
      <div class="landing-bg-radial"></div>
      <div class="landing-bg-grid"></div>

      <.landing_header authenticated={false} context={:login} />

      <section class="login-main landing-shell" aria-labelledby="login-heading">
        <div class="login-layout">
          <aside class="login-aside" aria-label="Why sign in">
            <a href="/" class="login-aside-brand" aria-label="Galx home">
              <.galx_logo show_tagline />
            </a>
            <p class="login-aside-kicker">🎴 YOUR GALX ACCOUNT</p>
            <h2 class="login-aside-title">One Google login for pulls, collection, and trading</h2>
            <p class="login-aside-lead">
              Sign in once with Google — no new username or password. Your avatars and marketplace activity stay tied to that account.
            </p>
            <.login_benefits />
            <p class="login-aside-footnote">
              Not ready yet?
              <a href={~p"/collections"}>Browse collections</a>
              or
              <a href={~p"/marketplace"}>explore the marketplace</a>
              first — no account required.
            </p>
          </aside>

          <div
            class={["login-card", @busy && "login-card-busy", !@auth_ready && "login-card-loading"]}
            id="firebase-auth-root"
            phx-hook="FirebaseAuth"
            data-config={Jason.encode!(@firebase_config)}
            data-return-to={@return_to}
          >
            <div :if={@busy} class="login-busy-overlay" aria-hidden="false">
              <div class="login-busy-panel" role="status" aria-live="assertive">
                <span class="login-busy-spinner" aria-hidden="true"></span>
                <p class="login-busy-title">{busy_title(@auth_status)}</p>
                <p class="login-busy-copy">{busy_copy(@auth_status)}</p>
              </div>
            </div>

            <p :if={@login_context} class="login-context-banner" role="status">{@login_context}</p>

            <h1 id="login-heading" class="login-title">{@login_headline}</h1>
            <p class="login-lead">
              Tap the button below to continue with Google — the same way you sign in to Gmail, YouTube, or Google Drive.
            </p>

            <.gmail_requirement />

            <div class="login-actions login-actions-primary">
              <button
                type="button"
                id="google-sign-in"
                class="login-google-btn"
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
                Secure Google sign-in. We never see your Google password.
              </p>
            </div>

            <div
              id="login-status"
              class="login-status"
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              <p :if={@auth_status && !@auth_error && !@busy} class="login-status-text">{@auth_status}</p>
            </div>

            <p :if={@auth_error} class="login-error" role="alert">
              {@auth_error}
              <span :if={@auth_ready and not @busy} class="login-error-hint">Try the Google button again.</span>
            </p>

            <p class="login-trust">
              <span class="login-trust-icon" aria-hidden="true">🔒</span>
              Google verifies your identity. Read our
              <a href={~p"/legal/privacy"}>Privacy policy</a>
              to see what Galx stores.
            </p>

            <.login_help />

            <p class="login-legal-links">
              By continuing you agree to our
              <a href={~p"/legal/terms"}>Terms</a>
              and
              <a href={~p"/legal/privacy"}>Privacy policy</a>.
            </p>
          </div>
        </div>
      </section>

      <.landing_footer authenticated={false} context={:minimal} />
    </div>
    """
  end

  @impl true
  def handle_info(:auth_bootstrap_timeout, socket) do
    if socket.assigns.auth_ready do
      {:noreply, socket}
    else
      {:noreply,
       assign(socket,
         auth_ready: true,
         auth_status: nil,
         auth_error:
           "Google sign-in is taking longer than expected. Check your connection, allow scripts from Google, then try again."
       )}
    end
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
       busy: false,
       auth_ready: true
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

  defp busy_title("Redirecting to Google…"), do: "Taking you to Google…"
  defp busy_title(_), do: "Finishing sign-in…"

  defp busy_copy("Redirecting to Google…"),
    do: "Choose your Google account on the next screen. You'll come back here automatically."

  defp busy_copy(_),
    do: "Almost done — setting up your Galx session."

  defp login_headline(_return_to, false), do: "Sign in to Galx"

  defp login_headline(return_to, true) do
    case path_only(return_to) do
      "/forge" -> "Sign in to open packs"
      "/forge/collection" <> _ -> "Sign in to view your avatars"
      "/forge/credits" <> _ -> "Sign in to buy credits"
      "/forge/watchlist" <> _ -> "Sign in to view your watchlist"
      "/forge/cases" <> _ -> "Sign in to browse all cases"
      "/batches/" <> _ -> "Sign in to view your batch"
      "/collections" <> _ -> "Sign in to browse collections"
      "/" -> "Sign in to Galx"
      "/marketplace/my" <> _ -> "Sign in to view your marketplace activity"
      "/marketplace/sell" <> _ -> "Sign in to list avatars for sale"
      "/marketplace/characters/" <> rest ->
        if String.contains?(rest, "/listings/") do
          "Sign in to place a bid"
        else
          "Sign in to bid or sell in this collection"
        end
      _ -> "Sign in to Galx"
    end
  end

  defp login_context(_return_to, false), do: nil

  defp login_context(return_to, true) do
    case path_only(return_to) do
      "/forge/collection" <> _ -> "Your avatars and pull history are saved to your Google account."
      "/forge/credits" <> _ -> "Credits and purchases are tied to your signed-in account."
      "/forge/watchlist" <> _ -> "Your watchlist syncs once you sign in with Google."
      "/forge/cases" <> _ -> "Browse and open packs after signing in with Google."
      "/forge" -> "You tried to open the Forge — sign in first to continue."
      "/marketplace/my" <> _ -> "Your bids, listings, and purchases live behind sign-in."
      "/marketplace/sell" <> _ -> "Listing avatars requires a signed-in Google account."
      "/marketplace/characters/" <> rest ->
        if String.contains?(rest, "/listings/") do
          "Place bids with credits once you're signed in with Google."
        else
          "Browse freely — sign in when you're ready to bid or sell."
        end
      "/batches/" <> _ -> "Batch progress and reveals are saved to your account."
      "/collections" <> _ -> "Browse collections freely — sign in when you're ready to pull from the Forge."
      _ -> nil
    end
  end

  defp page_title(_return_to, false), do: "Sign in · Galx"

  defp page_title(return_to, true) do
    login_headline(return_to, true) <> " · Galx"
  end

  defp path_only(return_to) when is_binary(return_to) do
    return_to |> URI.parse() |> Map.get(:path, return_to)
  end

  defp server_config_error do
    "Sign-in is temporarily unavailable. Please try again later."
  end
end
