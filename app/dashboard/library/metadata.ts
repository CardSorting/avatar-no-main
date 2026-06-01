/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Per-route metadata for `/dashboard/library`.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Library — Saved Avatars',
  description:
    'Browse, manage, and re-edit your saved AI avatars and community bookmarks inside your galx.ai library.',
  alternates: { canonical: '/dashboard/library' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
  openGraph: {
    title: 'Library · galx.ai',
    description: 'Your saved AI avatars and community bookmarks.',
    url: '/dashboard/library',
    type: 'website',
  },
};
