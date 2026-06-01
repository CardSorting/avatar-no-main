/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Per-route metadata for `/dashboard/billing`.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Billing — Plans & Credits',
  description:
    'Manage your galx.ai subscription, view remaining credits, and upgrade to Creator or Studio for higher limits and faster generations.',
  alternates: { canonical: '/dashboard/billing' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
  openGraph: {
    title: 'Billing · galx.ai',
    description: 'Manage your galx.ai subscription and credits.',
    url: '/dashboard/billing',
    type: 'website',
  },
};
