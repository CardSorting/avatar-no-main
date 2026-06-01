/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Metadata for `/billing/cancel` — the post-checkout cancellation page.
 * noindex; users restart checkout from `/dashboard/billing`.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Checkout Canceled',
  description:
    'Your galx.ai checkout was canceled. No charges were made. Restart whenever you are ready.',
  alternates: { canonical: '/billing/cancel' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false, 'max-snippet': 0, 'noarchive': true },
  },
};
