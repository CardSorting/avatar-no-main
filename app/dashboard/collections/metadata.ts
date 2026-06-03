/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Per-route metadata for `/dashboard/collections`.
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
  openGraph: {
    title: 'Collections · galx.ai',
    description: 'Your saved AI avatar collections.',
    url: '/dashboard/collections',
    type: 'website',
  },
};
