defmodule AvatarBackendWeb.LoginComponents do
  @moduledoc false
  use Phoenix.Component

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

  def login_steps(assigns) do
    ~H"""
    <ol class="login-steps" aria-label="How sign-in works">
      <li>
        <span class="login-step-num" aria-hidden="true">1</span>
        <span>Tap <strong>Sign in with Google</strong> below</span>
      </li>
      <li>
        <span class="login-step-num" aria-hidden="true">2</span>
        <span>Pick the Gmail account you want to use</span>
      </li>
      <li>
        <span class="login-step-num" aria-hidden="true">3</span>
        <span>Come back here — you&apos;ll land in the Forge ready to pull</span>
      </li>
    </ol>
    """
  end
end
