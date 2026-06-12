defmodule AvatarBackendWeb.LoginComponents do
  @moduledoc false
  use AvatarBackendWeb, :html

  def google_icon(assigns) do
    ~H"""
    <svg class="login-google-icon" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.842 2.078-1.796 2.717v2.257h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.965-2.184l-2.908-2.257c-.806.54-1.837.86-3.057.86-2.35 0-4.34-1.587-5.053-3.786H.957v2.332C2.438 15.983 5.482 18 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.947 10.633c-.18-.54-.282-1.117-.282-1.633s.102-1.093.282-1.633V4.835H.957C.347 6.175 0 7.55 0 9s.347 2.825.957 4.165l3.99-3.032z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.441 1.235l2.581-2.581C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.835L4.947 7.868C5.66 5.669 7.65 4.082 9 4.082z"
      />
    </svg>
    """
  end

  def gmail_requirement(assigns) do
    ~H"""
    <p class="login-gmail-note">
      <span class="login-gmail-badge" aria-hidden="true">
        <.google_icon />
      </span>
      <span>You&apos;ll need a <strong>Google account</strong> (Gmail or Google Workspace).</span>
    </p>
    """
  end

  def login_benefits(assigns) do
    ~H"""
    <ul class="login-benefits" aria-label="What you get after signing in">
      <li>
        <span class="login-benefit-icon" aria-hidden="true">🎴</span>
        <span>Open sealed packs and collect avatar characters</span>
      </li>
      <li>
        <span class="login-benefit-icon" aria-hidden="true">🏷️</span>
        <span>Bid, buy, and sell on the character marketplace</span>
      </li>
      <li>
        <span class="login-benefit-icon" aria-hidden="true">📦</span>
        <span>Keep your inventory synced across every visit</span>
      </li>
    </ul>
    """
  end

  def login_steps(assigns) do
    ~H"""
    <ol class="login-steps" aria-label="How sign-in works">
      <li>
        <span class="login-step-num" aria-hidden="true">1</span>
        <span>Tap <strong>Sign in with Google</strong></span>
      </li>
      <li>
        <span class="login-step-num" aria-hidden="true">2</span>
        <span>Choose the Google account you want to use</span>
      </li>
      <li>
        <span class="login-step-num" aria-hidden="true">3</span>
        <span>Return here — we&apos;ll take you to your destination</span>
      </li>
    </ol>
    """
  end

  def login_help(assigns) do
    ~H"""
    <details class="login-help">
      <summary>Need help signing in?</summary>
      <div class="login-help-body">
        <.login_steps />

        <div class="login-faq">
          <p><strong>Nothing happened when I clicked the button?</strong></p>
          <p>
            Your browser may have blocked the Google window. Allow pop-ups for this site, then try again.
            On phones, you&apos;ll be sent to Google in the same tab — use your back button if you change your mind.
          </p>

          <p><strong>Picked the wrong Google account?</strong></p>
          <p>
            Tap <strong>Sign in with Google</strong> again. Google will let you choose a different account.
          </p>

          <p><strong>Don&apos;t have Google?</strong></p>
          <p>
            Galx only supports Google sign-in today. You can still
            <a href={~p"/collections"}>browse collections</a>
            and the
            <a href={~p"/marketplace"}>marketplace</a>
            without an account.
          </p>
        </div>
      </div>
    </details>
    """
  end
end
