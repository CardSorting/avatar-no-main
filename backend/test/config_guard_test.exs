defmodule AvatarBackend.ConfigGuardTest do
  use ExUnit.Case, async: false

  import ExUnit.CaptureLog

  @config_keys [
    :strict_production_hardening,
    :firebase_auth_domain,
    :firebase_app_id,
    :stripe_secret_key
  ]

  setup do
    saved =
      Map.new(@config_keys, fn key -> {key, Application.get_env(:avatar_backend, key)} end)

    saved_env =
      %{
        "OPENROUTER_API_KEY" => System.get_env("OPENROUTER_API_KEY"),
        "STRIPE_SECRET_KEY" => System.get_env("STRIPE_SECRET_KEY")
      }

    on_exit(fn ->
      Enum.each(saved, fn {key, value} ->
        Application.put_env(:avatar_backend, key, value)
      end)

      restore_env("OPENROUTER_API_KEY", saved_env["OPENROUTER_API_KEY"])
      restore_env("STRIPE_SECRET_KEY", saved_env["STRIPE_SECRET_KEY"])
    end)

    :ok
  end

  test "validate! passes with file-backed ledger in test configuration" do
    assert :ok = AvatarBackend.ConfigGuard.validate!()
  end

  test "validate! warns when Stripe is missing in non-strict mode" do
    Application.put_env(:avatar_backend, :strict_production_hardening, false)
    Application.put_env(:avatar_backend, :stripe_secret_key, nil)
    System.delete_env("STRIPE_SECRET_KEY")

    log =
      capture_log(fn ->
        assert :ok = AvatarBackend.ConfigGuard.validate!()
      end)

    assert log =~ "Stripe is not configured (STRIPE_SECRET_KEY)"
  end

  test "validate! raises when Stripe is missing in strict production mode" do
    configure_strict_prerequisites()
    Application.put_env(:avatar_backend, :stripe_secret_key, nil)
    System.delete_env("STRIPE_SECRET_KEY")

    assert_raise RuntimeError, ~r/Stripe is not configured \(STRIPE_SECRET_KEY\)/, fn ->
      AvatarBackend.ConfigGuard.validate!()
    end
  end

  defp configure_strict_prerequisites do
    Application.put_env(:avatar_backend, :strict_production_hardening, true)
    Application.put_env(:avatar_backend, :firebase_auth_domain, "test.firebaseapp.com")
    Application.put_env(:avatar_backend, :firebase_app_id, "1:123:web:abc")
    Application.put_env(:avatar_backend, :stripe_secret_key, "sk_test_guard")
    System.put_env("OPENROUTER_API_KEY", "test-openrouter-key")
    System.put_env("STRIPE_SECRET_KEY", "sk_test_guard")
  end

  defp restore_env(key, value) do
    case value do
      nil -> System.delete_env(key)
      val -> System.put_env(key, val)
    end
  end
end
