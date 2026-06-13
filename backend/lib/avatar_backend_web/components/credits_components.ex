defmodule AvatarBackendWeb.CreditsComponents do
  @moduledoc false
  use AvatarBackendWeb, :html

  alias AvatarBackend.Marketplace.Presenter

  attr :credits, :integer, default: nil
  attr :credits_limit, :integer, default: nil
  attr :pack_cost, :integer, default: nil
  attr :bundles, :list, default: []
  attr :checkout_available, :boolean, default: false
  attr :checkout_busy, :boolean, default: false

  def buy_credits_panel(assigns) do
    ~H"""
    <section class="panel forge-credits-panel" id="forge-credits">
      <div class="forge-credits-head">
        <div>
          <p class="lead">
            Pick a bundle below. Credits pay for pack opens and marketplace bids.
          </p>
          <p :if={is_integer(@pack_cost)} class="forge-credits-meta">
            {Presenter.pack_open_cost_label(@pack_cost)}
          </p>
        </div>
        <div :if={is_integer(@credits)} class="forge-credits-balance">
          <span class="marketplace-wallet-label">Your balance</span>
          <strong class="marketplace-wallet-balance">
            {Presenter.format_credit_amount(@credits)} credits
          </strong>
          <p :if={is_integer(@credits_limit)} class="forge-credits-limit">
            {Presenter.credit_limit_label(@credits, @credits_limit)}
            <span :if={@credits >= @credits_limit}> · at limit</span>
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
          <p
            :if={is_integer(@pack_cost) and is_integer(bundle["credits"])}
            class="forge-credits-pack-equivalent"
          >
            {Presenter.bundle_pack_equivalent(bundle["credits"], @pack_cost)}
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

      <ul class="marketplace-trust-strip" aria-label="How credit purchases work">
        <li>Secure checkout via Stripe</li>
        <li>Credits appear on your balance after payment</li>
        <li>Outbid on marketplace? Credits return instantly</li>
      </ul>
    </section>
    """
  end

  attr :credits, :integer, default: nil
  attr :credits_limit, :integer, default: nil
  attr :pack_cost, :integer, default: nil
  attr :active_action, :atom, default: nil
  attr :variant, :atom, default: :full, values: [:full, :compact]

  def forge_wallet_bar(assigns) do
    assigns =
      assigns
      |> assign(:limit_percent, limit_percent(assigns))
      |> assign(:low_balance?, low_balance?(assigns))
      |> assign(:compact?, assigns.variant == :compact)

    ~H"""
    <div :if={is_integer(@credits)} class="marketplace-wallet-bar panel forge-wallet-bar">
      <div class="forge-wallet-stats">
        <div class="forge-wallet-stat">
          <span class="marketplace-wallet-label">Your balance</span>
          <strong class="marketplace-wallet-balance" data-forge-stat="credits">
            {Presenter.format_credit_amount(@credits)} credits
          </strong>
        </div>
        <div :if={is_integer(@pack_cost) and not @compact?} class="forge-wallet-stat">
          <span class="marketplace-wallet-label">Pack price</span>
          <strong>{Presenter.pack_price_tag(@pack_cost)}</strong>
        </div>
        <div :if={is_integer(@pack_cost) and not @compact?} class="forge-wallet-stat">
          <span class="marketplace-wallet-label">Ready to open</span>
          <strong>{Presenter.packs_affordable_label(@credits, @pack_cost)}</strong>
        </div>
      </div>

      <div class="marketplace-wallet-actions">
        <a
          href={~p"/forge/credits"}
          class={wallet_action_class(@active_action == :credits, true)}
        >
          Add credits
        </a>
        <a
          href={~p"/forge/collection"}
          class={wallet_action_class(@active_action == :collection, false)}
        >
          My avatars
        </a>
        <a href={~p"/marketplace"} class="marketplace-wallet-action">Marketplace</a>
      </div>

      <div :if={is_integer(@credits_limit) and @credits_limit > 0} class="forge-wallet-limit">
        <div class="forge-wallet-limit-head">
          <span class="marketplace-wallet-label">Account limit</span>
          <span class="forge-wallet-limit-value">
            {Presenter.credit_limit_label(@credits, @credits_limit)}
          </span>
        </div>
        <div
          class="progress-bar forge-wallet-limit-bar"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={@limit_percent}
          aria-label="Credit limit used"
        >
          <div class="progress-fill" style={"width: #{@limit_percent}%"} />
        </div>
      </div>

      <p
        :if={@low_balance? and is_integer(@pack_cost) and @active_action not in [:credits, nil]}
        class="marketplace-wallet-hint"
        role="status"
      >
        {Presenter.forge_low_balance_message(@credits, @pack_cost)}
        <a href={~p"/forge/credits"} class="marketplace-link">Add credits →</a>
      </p>
    </div>
    """
  end

  # Kept for backwards compatibility — delegates to the richer wallet bar.
  def credits_strip(assigns), do: forge_wallet_bar(assigns)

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

  defp limit_percent(%{credits: credits, credits_limit: limit})
       when is_integer(credits) and is_integer(limit) do
    Presenter.credit_limit_percent(credits, limit)
  end

  defp limit_percent(_), do: 0

  defp low_balance?(%{credits: credits, pack_cost: pack_cost})
       when is_integer(credits) and is_integer(pack_cost) do
    credits < pack_cost
  end

  defp low_balance?(_), do: false

  defp buy_button_label(false, _, _, _), do: "Checkout unavailable"
  defp buy_button_label(true, true, _, _), do: "Opening checkout…"

  defp buy_button_label(true, false, credits, limit) when is_integer(credits) and is_integer(limit) and credits >= limit,
    do: "At credit limit"

  defp buy_button_label(true, false, _, _), do: "Buy with card"

  defp wallet_action_class(true, _), do: "marketplace-wallet-action marketplace-wallet-action-primary"
  defp wallet_action_class(_, _), do: "marketplace-wallet-action"
end
