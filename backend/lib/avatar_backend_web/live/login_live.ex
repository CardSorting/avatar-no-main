defmodule AvatarBackendWeb.LoginLive do
  use AvatarBackendWeb, :live_view

  alias AvatarBackend.FirebaseConfig

  @impl true
  def mount(_params, _session, socket) do
    if FirebaseConfig.configured?() do
      {:ok,
       assign(socket,
         page_title: "Sign in",
         firebase_config: FirebaseConfig.client_config(),
         auth_error: nil,
         busy: false
       )}
    else
      {:ok,
       assign(socket,
         page_title: "Sign in",
         firebase_config: %{},
         auth_error: "Firebase is not configured on the server.",
         busy: false
       )}
    end
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="auth-page" id="firebase-auth-root" phx-hook="FirebaseAuth" data-config={Jason.encode!(@firebase_config)}>
      <section class="panel auth-panel">
        <h1>Sign in</h1>
        <p class="lead">Use your Firebase account to access Gacha Forge.</p>

        <p :if={@auth_error} class="auth-error" role="alert">{@auth_error}</p>

        <form id="email-sign-in" class="auth-form" phx-submit="ignore">
          <label>
            <span>Email</span>
            <input type="email" name="email" autocomplete="email" required disabled={@busy or @firebase_config == %{}} />
          </label>
          <label>
            <span>Password</span>
            <input type="password" name="password" autocomplete="current-password" required disabled={@busy or @firebase_config == %{}} />
          </label>
          <div class="actions">
            <.button type="submit" class="btn-primary" disabled={@busy or @firebase_config == %{}}>
              {if @busy, do: "Signing in…", else: "Sign in with email"}
            </.button>
          </div>
        </form>

        <div class="auth-divider"><span>or</span></div>

        <div class="actions">
          <.button type="button" id="google-sign-in" class="btn-secondary" disabled={@busy or @firebase_config == %{}}>
            Continue with Google
          </.button>
        </div>

        <p class="auth-legal-links">
          <a href={~p"/legal/terms"}>Terms</a>
          ·
          <a href={~p"/legal/privacy"}>Privacy</a>
        </p>
      </section>
    </div>
    """
  end

  @impl true
  def handle_event("ignore", _params, socket), do: {:noreply, socket}

  @impl true
  def handle_event("auth_error", %{"message" => message}, socket) do
    {:noreply, assign(socket, auth_error: message, busy: false)}
  end

  @impl true
  def handle_event("auth_busy", %{"busy" => busy}, socket) do
    {:noreply, assign(socket, busy: busy == "true")}
  end
end
