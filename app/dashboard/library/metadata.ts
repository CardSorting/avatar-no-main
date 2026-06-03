/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Legacy `/dashboard/library` — redirects to collections.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Collections — Saved Avatars',
  description:
    'Browse, filter, and manage your saved AI avatar collections inside your galx.ai studio.',
  alternates: { canonical: '/dashboard/collections' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};
