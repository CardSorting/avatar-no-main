defmodule AvatarBackendWeb.LegalComponents do
  @moduledoc false
  use AvatarBackendWeb, :html

  attr :active, :atom, required: true

  def nav(assigns) do
    ~H"""
    <nav class="legal-nav" aria-label="Legal pages">
      <a href={~p"/legal/terms"} class={["legal-nav-link", @active == :terms && "legal-nav-link-active"]}>
        Terms
      </a>
      <a href={~p"/legal/privacy"} class={["legal-nav-link", @active == :privacy && "legal-nav-link-active"]}>
        Privacy
      </a>
      <a
        href={~p"/legal/marketplace"}
        class={["legal-nav-link", @active == :marketplace && "legal-nav-link-active"]}
      >
        Marketplace rules
      </a>
    </nav>
    """
  end

  def draft_notice(assigns) do
    ~H"""
    <p class="legal-draft-notice" role="note">
      <strong>Draft policy.</strong>
      This copy is for product transparency only and has not been reviewed by legal counsel.
      Do not rely on it for compliance decisions.
    </p>
    """
  end

  def footer_links(assigns) do
    ~H"""
    <nav class="legal-footer-links" aria-label="Legal">
      <a href={~p"/legal/terms"}>Terms</a>
      <a href={~p"/legal/privacy"}>Privacy</a>
      <a href={~p"/legal/marketplace"}>Marketplace rules</a>
    </nav>
    """
  end

  def terms_content(assigns) do
    ~H"""
    <article class="legal-prose">
      <h1>Terms of service</h1>
      <p class="legal-updated">Last updated: June 2026 · Galx (Avatar Forge)</p>

      <section>
        <h2>1. The service</h2>
        <p>
          Galx lets signed-in users open gacha packs, collect generated avatar instances, and trade them on a
          credit-based character marketplace. By using the service you agree to these terms and our
          <a href={~p"/legal/privacy"}>Privacy policy</a>.
        </p>
      </section>

      <section>
        <h2>2. Accounts</h2>
        <p>
          Sign-in is provided through Firebase Authentication. You are responsible for activity on your account.
          We may suspend or terminate access for abuse, fraud, or violations of marketplace rules.
        </p>
      </section>

      <section>
        <h2>3. Virtual credits</h2>
        <ul>
          <li>Credits are a virtual balance used to bid on marketplace auctions. They are <strong>not</strong> real currency.</li>
          <li>Credits have no cash value and are non-refundable except where product rules explicitly provide a refund (for example, automatic return of escrowed bid credits when you are outbid).</li>
          <li>We may adjust credit grants, pricing, or ledger rules as the product evolves.</li>
        </ul>
      </section>

      <section>
        <h2>4. Generated content &amp; collectibles</h2>
        <p>
          Avatars are produced from your pulls and batch jobs using third-party image models. You receive a
          platform license to use avatars you own within Galx and related export flows we provide. You may not
          use the service to generate unlawful, harassing, or infringing content.
        </p>
      </section>

      <section>
        <h2>5. Marketplace</h2>
        <p>
          Auction rules, seller obligations, and bid behavior are described in our
          <a href={~p"/legal/marketplace"}>Marketplace rules</a>. Marketplace participation requires a signed-in account with sufficient credits.
        </p>
      </section>

      <section>
        <h2>6. Termination &amp; data</h2>
        <p>
          You may stop using Galx at any time. We retain ownership records, ledger entries, and auction history
          as needed to operate the service and resolve disputes. See the Privacy policy for deletion requests.
        </p>
      </section>

      <section>
        <h2>7. Disclaimers</h2>
        <p>
          The service is provided “as is” without warranties. We do not guarantee uninterrupted generation,
          marketplace liquidity, or preservation of any particular avatar image URL.
        </p>
      </section>
    </article>
    """
  end

  def privacy_content(assigns) do
    ~H"""
    <article class="legal-prose">
      <h1>Privacy policy</h1>
      <p class="legal-updated">Last updated: June 2026 · Galx (Avatar Forge)</p>

      <section>
        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Account identity</strong> — Firebase Authentication provides a stable user id and may include email or provider metadata handled by Google.
          </li>
          <li>
            <strong>Gameplay &amp; ownership</strong> — gacha registry entries (which instances you own), watchlists, pull history, and credit ledger balances.
          </li>
          <li>
            <strong>Marketplace activity</strong> — listings you create, bids placed, settlement outcomes, and saved listing bookmarks.
          </li>
          <li>
            <strong>Generation prompts</strong> — text prompts and model parameters sent to OpenRouter when avatars are generated.
          </li>
          <li>
            <strong>Generated images</strong> — URLs pointing to images stored on our infrastructure or optional Backblaze B2 / CDN storage.
          </li>
        </ul>
      </section>

      <section>
        <h2>How we use data</h2>
        <p>
          Data is used to authenticate you, mint and transfer collectibles, run auctions, display activity feeds,
          and operate credits. We do not sell personal data to third parties.
        </p>
      </section>

      <section>
        <h2>Third-party services</h2>
        <ul>
          <li>
            <a href="https://firebase.google.com/terms" target="_blank" rel="noopener noreferrer">Firebase</a>
            — authentication
          </li>
          <li>
            <a href="https://openrouter.ai/" target="_blank" rel="noopener noreferrer">OpenRouter</a>
            — image generation API
          </li>
          <li>
            <a href="https://www.backblaze.com/company/terms.html" target="_blank" rel="noopener noreferrer">Backblaze B2</a>
            — optional object storage / CDN
          </li>
        </ul>
        <p>Each provider processes data under its own terms and privacy policies.</p>
      </section>

      <section>
        <h2>Retention &amp; deletion</h2>
        <p>
          Registry, ledger, and marketplace records may be retained to prevent fraud and preserve auction
          integrity. To request account or data deletion, contact the project maintainers through your usual
          support channel. Fulfillment may require verifying Firebase identity ownership.
        </p>
      </section>

      <section>
        <h2>Security</h2>
        <p>
          Authentication, secrets, and production configuration are documented in the project security guide
          shipped with the repository.
        </p>
      </section>
    </article>
    """
  end

  def marketplace_rules_content(assigns) do
    ~H"""
    <article class="legal-prose">
      <h1>Marketplace rules</h1>
      <p class="legal-updated">Last updated: June 2026 · Galx credit auctions</p>

      <section>
        <h2>Auction format</h2>
        <ul>
          <li>Listings are <strong>English auctions</strong> priced in virtual credits.</li>
          <li>The starting price is the minimum opening bid. Each new bid must meet the published minimum increment.</li>
          <li>When the timer ends, the highest bidder wins and credits settle automatically.</li>
          <li>Listings with zero bids expire without a sale.</li>
        </ul>
      </section>

      <section>
        <h2>Bidding &amp; escrow</h2>
        <ul>
          <li>Placing a bid escrows credits from your ledger balance.</li>
          <li>If you are outbid, escrowed credits return to your balance immediately.</li>
          <li>Winning bidders are charged the final hammer price at settlement; sellers receive credits minus platform rules in effect at settlement time.</li>
        </ul>
      </section>

      <section>
        <h2>Seller rules</h2>
        <ul>
          <li>Only avatars you own with a finished generated image may be listed.</li>
          <li>Sellers may cancel a listing <strong>only before the first bid</strong>.</li>
          <li>Each collectible may have at most one active listing at a time.</li>
        </ul>
      </section>

      <section>
        <h2>Prohibited listings</h2>
        <p>Do not list content that is illegal, harassing, hateful, or infringes others’ intellectual property. We may remove listings and suspend accounts that violate these rules.</p>
      </section>

      <section>
        <h2>Disputes</h2>
        <p>
          Galx v1 does not provide automated arbitration. Disputes are handled manually on a best-effort basis.
          Settlement and ownership transfer are final once an auction is marked sold in the ledger and registry.
        </p>
      </section>

      <section>
        <h2>Saved listings</h2>
        <p>
          Bookmarking a listing does not place a bid. In-app alerts for ending-soon or outbid events may appear
          when you are signed in; email or push notifications are not guaranteed in the current release.
        </p>
      </section>
    </article>
    """
  end
end
