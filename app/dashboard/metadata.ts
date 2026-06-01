/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Per-route metadata for `/dashboard`. The page is rendered through a
 * client `<AvatarApp>` shell, so we keep the metadata in this sibling
 * file and the runtime page in `page.tsx`.
 *
 * `robots: { index: false }` — the dashboard is behind authentication
 * and must not be crawled or indexed.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Dashboard',
  description:
    'Your galx.ai studio overview — credits, plan, and quick actions to forge, edit, and manage your AI avatars.',
  alternates: { canonical: '/dashboard' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
  openGraph: {
    title: 'Dashboard · galx.ai',
    description: 'Your galx.ai studio overview.',
    url: '/dashboard',
    type: 'website',
  },
};
