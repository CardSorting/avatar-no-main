defmodule AvatarBackendWeb.CreditsComponents do
  @moduledoc false
  use AvatarBackendWeb, :html

  alias AvatarBackend.Marketplace.Presenter

  attr :credits, :integer, default: nil
  attr :credits_limit, :integer, default: nil
  attr :bundles, :list, default: []
  attr :checkout_available, :boolean, default: false
  attr :checkout_busy, :boolean, default: false

  def buy_credits_panel(assigns) do
    ~H"""
    <section class="panel forge-credits-panel" id="forge-credits">
      <div class="forge-credits-head">
        <div>
          <h1>Top up credits</h1>
          <p class="lead">
            Credits power marketplace bids and forge pulls. Purchases top off your balance up to your account limit.
          </p>
        </div>
        <div :if={is_integer(@credits)} class="forge-credits-balance">
          <span class="marketplace-wallet-label">Your balance</span>
          <strong class="marketplace-wallet-balance">{Presenter.credits_balance_label(@credits)}</strong>
          <p :if={is_integer(@credits_limit)} class="forge-credits-limit">
            Limit {Presenter.format_credits(@credits_limit)}
            <span :if={@credits >= @credits_limit}> · at cap</span>
          </p>
        </div>
      </div>

      <p :if={not @checkout_available} class="forge-credits-unavailable" role="status">
        Card checkout is not configured yet. Bundles below show list pricing — contact your admin to enable Stripe.
      </p>

      <div class="forge-credits-grid">
        <article :for={bundle <- @bundles} class="forge-credits-card">
          <div class="forge-credits-card-head">
            <h2>{bundle["name"]}</h2>
            <p class="forge-credits-price">{format_bundle_price(bundle)}</p>
          </div>
          <p class="forge-credits-description">{bundle["description"]}</p>
          <p class="forge-credits-amount">
            +{Presenter.format_credits(bundle["credits"])} credits
          </p>
          <button
            type="button"
            class="btn-gacha forge-credits-buy"
            phx-click="buy_credits"
            phx-value-bundle-id={bundle["id"]}
            disabled={not @checkout_available or @checkout_busy or at_credit_cap?(@credits, @credits_limit)}
          >
            {buy_button_label(@checkout_available, @checkout_busy, @credits, @credits_limit)}
          </button>
        </article>
      </div>

      <ul class="forge-credits-trust" aria-label="How credit purchases work">
        <li>Secure checkout via Stripe</li>
        <li>Credits land on your ledger after payment</li>
        <li>Top-offs respect your account credit limit</li>
      </ul>
    </section>
    """
  end

  attr :credits, :integer, default: nil
  attr :credits_limit, :integer, default: nil

  def credits_strip(assigns) do
    ~H"""
    <div :if={is_integer(@credits)} class="forge-credits-strip panel">
      <div>
        <span class="marketplace-wallet-label">Credits</span>
        <strong>{Presenter.credits_balance_label(@credits)}</strong>
        <span :if={is_integer(@credits_limit)} class="forge-credits-strip-limit">
          / {Presenter.format_credits(@credits_limit)}
        </span>
      </div>
      <a href={~p"/forge/credits"} class="gacha-inline-link">Top up →</a>
    </div>
    """
  end

  defp format_bundle_price(%{"priceCents" => cents, "currency" => "usd"}), do: format_usd(cents)
  defp format_bundle_price(%{"priceCents" => cents, "currency" => currency}), do: "#{cents} #{currency}"
  defp format_bundle_price(_), do: "—"

  defp format_usd(cents) when is_integer(cents) do
    dollars = div(cents, 100)
    remainder = rem(cents, 100)
    "$#{dollars}.#{String.pad_leading(Integer.to_string(remainder), 2, "0")}"
  end

  defp at_credit_cap?(credits, limit) when is_integer(credits) and is_integer(limit), do: credits >= limit
  defp at_credit_cap?(_, _), do: false

  defp buy_button_label(false, _, _, _), do: "Checkout unavailable"
  defp buy_button_label(true, true, _, _), do: "Opening checkout…"
  defp buy_button_label(true, false, credits, limit) when is_integer(credits) and is_integer(limit) and credits >= limit,
    do: "At credit limit"

  defp buy_button_label(true, false, _, _), do: "Buy with card"
end
