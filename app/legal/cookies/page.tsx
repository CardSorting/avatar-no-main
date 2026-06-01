/**
 * [LAYER: INFRASTRUCTURE]
 *
 * `/legal/cookies` — galx.ai Cookie Policy.
 */

import type { Metadata } from 'next';
import { LegalDocument } from '../../../components/seo/LegalDocument';

const TITLE = 'Cookie Policy';
const DESCRIPTION =
  'How galx.ai uses cookies and similar technologies for authentication, preference storage, and anonymous analytics.';
const PATH = '/legal/cookies';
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

export default function CookiesPage() {
  return (
    <LegalDocument
      title={TITLE}
      description={DESCRIPTION}
      canonicalPath={PATH}
      lastUpdated={LAST_UPDATED}
      effectiveDate={EFFECTIVE}
    >
      <p>
        This Cookie Policy explains what cookies and similar technologies
        are, which ones galx.ai uses, and how you can control them.
      </p>

      <h2>1. What are cookies?</h2>
      <p>Cookies are small text files placed in your browser by a
        website. We also use related technologies such as
        <code>localStorage</code>, <code>sessionStorage</code>, and
        IndexedDB, which this policy collectively refers to as
        &ldquo;cookies&rdquo;.</p>

      <h2>2. Cookies we use</h2>
      <table>
        <thead>
          <tr>
            <th>Cookie</th>
            <th>Purpose</th>
            <th>Provider</th>
            <th>Lifetime</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><code>__session</code></td>
            <td>Authentication session for signed-in users.</td>
            <td>Firebase / us</td>
            <td>Session</td>
          </tr>
          <tr>
            <td><code>galx_remix_seed_prompt</code></td>
            <td>Carries the prompt from the community gallery into the
              forge when you click &ldquo;Remix&rdquo;.</td>
            <td>Us</td>
            <td>Session</td>
          </tr>
          <tr>
            <td><code>galx_theme</code></td>
            <td>Stores your light/dark preference.</td>
            <td>Us</td>
            <td>1 year</td>
          </tr>
          <tr>
            <td><code>_ga</code>, <code>_ga_*</code></td>
            <td>Anonymous analytics (page views, referrer, device class).</td>
            <td>Google Analytics 4</td>
            <td>Up to 2 years</td>
          </tr>
        </tbody>
      </table>

      <h2>3. Strictly necessary cookies</h2>
      <p>Authentication and security cookies are strictly necessary for
        the Service to work. They do not require consent in most
        jurisdictions.</p>

      <h2>4. Analytics</h2>
      <p>We use Google Analytics 4 in &ldquo;privacy-friendly&rdquo; mode
        (IP anonymized, no advertising features). You can opt out with
        the{' '}
        <a
          href="https://tools.google.com/dlpage/gaoptout"
          rel="noreferrer noopener"
          target="_blank"
        >
          Google Analytics Opt-out Browser Add-on
        </a>{' '}
        or a content blocker.</p>

      <h2>5. Third-party cookies</h2>
      <p>Some cookies are set by third parties whose services we use to
        run galx.ai (Firebase, OpenRouter, Stripe). Their use is governed
        by the respective third party&rsquo;s privacy policy.</p>

      <h2>6. Your choices</h2>
      <ul>
        <li>Most browsers let you block or delete cookies in their
          settings. Blocking strictly necessary cookies will break login.</li>
        <li>Use a content blocker such as uBlock Origin or Privacy Badger
          to prevent analytics scripts from loading.</li>
        <li>For European Economic Area users, the cookie banner presents
          a granular accept / reject choice for non-essential categories.</li>
      </ul>

      <h2>7. Do Not Track</h2>
      <p>We honor the Global Privacy Control (GPC) and Do Not Track (DNT)
        signals as opt-outs for non-essential cookies where technically
        feasible.</p>

      <h2>8. Changes</h2>
      <p>We will update this policy when we add or remove cookies. The
        &ldquo;Last updated&rdquo; date at the top of the page reflects
        the current version.</p>

      <h2>9. Contact</h2>
      <p>galx.ai · privacy@galx.ai</p>
    </LegalDocument>
  );
}
