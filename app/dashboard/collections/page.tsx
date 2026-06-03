/**
 * [LAYER: INFRASTRUCTURE]
 *
 * `/dashboard/collections` route — dedicated page for browsing and
 * managing saved avatar collections. Per-route metadata declared inline.
 * `robots: { index: false }` — auth-only screen.
 */

import type { Metadata } from 'next';
import { AvatarApp } from '../../../components/AvatarApp';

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

export default function CollectionsPage() {
  return (
    <AvatarApp
      initialRoute="dashboard"
      initialDashboardTab="collections"
    />
  );
}
