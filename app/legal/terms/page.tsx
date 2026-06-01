/**
 * [LAYER: INFRASTRUCTURE]
 *
 * `/legal/terms` — galx.ai Terms of Service.
 */

import type { Metadata } from 'next';
import { LegalDocument } from '../../../components/seo/LegalDocument';

const TITLE = 'Terms of Service';
const DESCRIPTION =
  'The rules that govern your use of galx.ai — accounts, plans, content ownership, acceptable use, and termination.';
const PATH = '/legal/terms';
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

export default function TermsPage() {
  return (
    <LegalDocument
      title={TITLE}
      description={DESCRIPTION}
      canonicalPath={PATH}
      lastUpdated={LAST_UPDATED}
      effectiveDate={EFFECTIVE}
    >
      <p>
        These Terms of Service form an agreement between you and galx.ai.
        They govern your use of our website, applications, and services.
        By creating an account or using the Service, you accept these
        terms.
      </p>

      <h2>1. Eligibility</h2>
      <p>You must be at least 13 years old to use the Service. By using
        it, you represent that you meet this requirement.</p>

      <h2>2. Accounts</h2>
      <ul>
        <li>You are responsible for keeping your credentials secure and
          for activity that occurs under your account.</li>
        <li>Provide accurate registration information and keep it
          current.</li>
        <li>Notify us immediately of any unauthorized use.</li>
      </ul>

      <h2>3. Plans and billing</h2>
      <h3>3.1 Free tier</h3>
      <p>The Free plan includes a monthly allowance of generations and
        access to the public community gallery. Free generations that are
        not used do not roll over.</p>
      <h3>3.2 Paid plans</h3>
      <p>Creator and Studio plans are billed monthly in advance through
        Stripe. Prices and inclusions are described on the
        <a href="/onboarding/creator/overview">onboarding</a> page and at
        checkout.</p>
      <h3>3.3 Cancellation and refunds</h3>
      <p>You can cancel at any time from the billing dashboard. Service
        continues until the end of the current billing period. Except
        where required by law, fees are non-refundable.</p>

      <h2>4. Content and intellectual property</h2>
      <h3>4.1 Your content</h3>
      <p>You retain ownership of the prompts, traits, and original images
        you upload. You grant galx.ai a worldwide, non-exclusive,
        royalty-free license to host, process, transmit, and display that
        content solely to operate the Service.</p>
      <h3>4.2 Generated avatars</h3>
      <p>Subject to your plan and compliance with these terms, you may
        use generated avatars for personal and commercial purposes.
        Studio plan subscribers receive full commercial rights; Free and
        Creator plans receive a non-exclusive license for personal and
        small-team commercial use.</p>
      <h3>4.3 Our content</h3>
        <p>The Service itself — software, design, trademarks, and the
        galx.ai name — is owned by galx.ai and protected by intellectual
        property law.</p>

      <h2>5. Acceptable use</h2>
      <p>You agree <strong>not</strong> to use the Service to:</p>
      <ul>
        <li>Generate content that is illegal, infringing, defamatory,
          harassing, or sexually explicit involving real people.</li>
        <li>Impersonate any person or entity, or misrepresent your
          affiliation.</li>
        <li>Attempt to reverse-engineer, scrape at scale, or otherwise
          interfere with the Service or its security.</li>
        <li>Circumvent rate limits, generation quotas, or paywalls.</li>
        <li>Use the Service to train competing models or to build a
          product that substitutes for galx.ai.</li>
      </ul>
      <p>We may suspend or terminate accounts that violate this section.</p>

      <h2>6. Third-party services</h2>
      <p>The Service depends on third parties including Firebase, Cloudflare,
        and Stripe. We are not responsible for outages or policy changes
        caused by those providers.</p>

      <h2>7. Disclaimers</h2>
      <p>THE SERVICE IS PROVIDED &ldquo;AS IS&rdquo; AND &ldquo;AS
        AVAILABLE&rdquo; WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR
        IMPLIED, INCLUDING BUT NOT LIMITED TO WARRANTIES OF
        MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND
        NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE SERVICE WILL BE
        UNINTERRUPTED, ERROR-FREE, OR FREE OF HARMFUL COMPONENTS.</p>

      <h2>8. Limitation of liability</h2>
      <p>TO THE MAXIMUM EXTENT PERMITTED BY LAW, galx.ai WILL NOT BE
        LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR
        PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS OR REVENUES, WHETHER
        INCURRED DIRECTLY OR INDIRECTLY, OR ANY LOSS OF DATA, USE, OR
        GOODWILL. OUR TOTAL LIABILITY FOR ANY CLAIM RELATING TO THE
        SERVICE WILL NOT EXCEED THE GREATER OF (A) US $100 OR (B) THE
        AMOUNT YOU PAID US IN THE 12 MONTHS BEFORE THE CLAIM.</p>

      <h2>9. Indemnification</h2>
      <p>You agree to defend and indemnify galx.ai from any claim arising
        out of your use of the Service in violation of these terms or
        applicable law.</p>

      <h2>10. Termination</h2>
      <p>We may suspend or terminate access at any time for conduct that
        violates these terms or is otherwise harmful to other users. You
        may close your account at any time from the dashboard or by
        emailing support.</p>

      <h2>11. Governing law</h2>
      <p>These terms are governed by the laws of the State of Delaware,
        United States, without regard to its conflict-of-law rules. Any
        dispute will be resolved in the state or federal courts located
        in Delaware.</p>

      <h2>12. Changes</h2>
      <p>We may update these terms. Material changes will be announced by
        email and an in-product banner at least 14 days before they take
        effect. Continued use after the effective date constitutes
        acceptance.</p>

      <h2>13. Contact</h2>
      <p>galx.ai · legal@galx.ai</p>
    </LegalDocument>
  );
}
