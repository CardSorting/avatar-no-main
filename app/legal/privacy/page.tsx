/**
 * [LAYER: INFRASTRUCTURE]
 *
 * `/legal/privacy` — galx.ai Privacy Policy. Server component so it
 * ships zero JS and is fully crawlable.
 */

import type { Metadata } from 'next';
import { LegalDocument } from '../../../components/seo/LegalDocument';

const TITLE = 'Privacy Policy';
const DESCRIPTION =
  'How galx.ai collects, uses, and protects your personal information across the avatar forge, community gallery, and billing flows.';
const PATH = '/legal/privacy';
const LAST_UPDATED = '2026-05-31';
const EFFECTIVE = '2026-05-31';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  robots: { index: true, follow: true },
  openGraph: {
    title: `${TITLE} · galx.ai`,
    description: DESCRIPTION,
    url: PATH,
    type: 'article',
  },
};

export default function PrivacyPage() {
  return (
    <LegalDocument
      title={TITLE}
      description={DESCRIPTION}
      canonicalPath={PATH}
      lastUpdated={LAST_UPDATED}
      effectiveDate={EFFECTIVE}
    >
      <p>
        This Privacy Policy explains how galx.ai (&ldquo;galx.ai&rdquo;,
        &ldquo;we&rdquo;, &ldquo;us&rdquo;, or &ldquo;our&rdquo;) collects,
        uses, and shares information about you when you use our website,
        applications, and services (collectively, the &ldquo;Service&rdquo;).
        By using the Service you agree to the terms below.
      </p>

      <h2>1. Information we collect</h2>
      <p>We collect information you provide directly, information we get
        from your use of the Service, and limited information from third
        parties such as authentication providers.</p>
      <h3>1.1 Account data</h3>
      <ul>
        <li>Email address, display name, and avatar URL when you sign up.</li>
        <li>Authentication identifiers from Firebase Authentication or
          social login providers you choose to connect.</li>
        <li>Billing details (plan tier, credit balance, Stripe customer ID).
          Card numbers are <strong>never</strong> stored on our servers —
          Stripe is the merchant of record.</li>
      </ul>
      <h3>1.2 Content data</h3>
      <ul>
        <li>Prompts, trait selections, generated images, and remix seeds you
          create or save inside the forge.</li>
        <li>Community posts, comments, likes, and saves when you participate
          in the public gallery.</li>
      </ul>
      <h3>1.3 Usage and device data</h3>
      <ul>
        <li>IP address, user agent, referrer, and approximate location
          (city / country) for security and rate-limiting.</li>
        <li>Anonymous analytics events (page views, button presses) via a
          privacy-respecting analytics provider.</li>
      </ul>

      <h2>2. How we use information</h2>
      <ul>
        <li><strong>Provide the Service</strong> — generate avatars, store
          your library, render the community feed, and process billing.</li>
        <li><strong>Improve the Service</strong> — aggregate usage trends,
          detect abuse, and tune generation models.</li>
        <li><strong>Communicate</strong> — send transactional emails
          (receipts, security alerts) and, with your consent, product
          updates.</li>
        <li><strong>Comply with law</strong> — respond to valid legal
          requests and enforce our <a href="/legal/terms">Terms</a>.</li>
      </ul>

      <h2>3. Sharing and disclosure</h2>
      <p>We do not sell your personal information. We share data only with:</p>
      <ul>
        <li><strong>Service providers</strong> — Firebase / Google Cloud
          (auth, database, storage), OpenRouter (image generation), Stripe
          (payments), and our email provider. Each is bound by a
          data-processing agreement.</li>
        <li><strong>The public gallery</strong> — anything you post to the
          community gallery is public by design. Remove a post to take it
          down.</li>
        <li><strong>Legal</strong> — when we believe in good faith that
          disclosure is necessary to comply with a law, court order, or
          to protect our rights or the safety of others.</li>
      </ul>

      <h2>4. Cookies and local storage</h2>
      <p>We use a small number of first-party cookies and browser storage
        for session management, theme preference, and the remix-seed
        handoff. See our <a href="/legal/cookies">Cookie Policy</a> for
        details.</p>

      <h2>5. Data retention</h2>
      <p>Account data is retained for the life of your account and
        deleted within 30 days of closure. Generated content is retained
        until you delete it. Backups may persist for up to 90 additional
        days before being overwritten.</p>

      <h2>6. Your rights</h2>
      <p>Depending on where you live, you may have the right to access,
        correct, export, or delete your personal information, and to
        object to or restrict certain processing. Email{' '}
        <a href="mailto:privacy@galx.ai">privacy@galx.ai</a> to exercise
        these rights. We respond within 30 days.</p>

      <h2>7. Security</h2>
      <p>We encrypt data in transit (TLS 1.2+) and at rest, require
        Firebase App Check on sensitive endpoints, and run periodic
        dependency audits. No system is perfectly secure; if we discover
        a breach affecting you, we will notify you in accordance with
        applicable law.</p>

      <h2>8. Children</h2>
      <p>The Service is not directed to children under 13, and we do not
        knowingly collect personal information from them. If you believe
        a child has created an account, contact us and we will delete it.</p>

      <h2>9. International transfers</h2>
      <p>We are based in the United States and use providers in the US,
        EU, and globally. Where required, we rely on Standard Contractual
        Clauses for cross-border transfers.</p>

      <h2>10. Changes to this policy</h2>
      <p>We will post any material changes here and, for significant
        changes, notify you by email at least 14 days before they take
        effect.</p>

      <h2>11. Contact</h2>
      <p>galx.ai · privacy@galx.ai</p>
    </LegalDocument>
  );
}
