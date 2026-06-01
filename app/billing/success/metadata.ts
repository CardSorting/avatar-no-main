/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Metadata for `/billing/success` — the post-checkout confirmation page.
 * noindex; it auto-redirects users to the billing dashboard after 2.5s.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Payment Received',
  description: 'Your galx.ai payment was received. Redirecting to your billing dashboard.',
  alternates: { canonical: '/billing/success' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false, 'max-snippet': 0, 'noarchive': true },
  },
};
