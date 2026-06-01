/**
 * [LAYER: INFRASTRUCTURE]
 *
 * `/dashboard` route. Renders the same `<AvatarApp>` shell as the home
 * page, but with the dashboard sub-routes active. Per-route metadata is
 * declared inline because the sibling `metadata.ts` resolution is
 * inconsistent for client-component pages in this Next.js 16 build.
 *
 * `robots: { index: false }` — the dashboard is behind authentication
 * and must not be crawled or indexed.
 */

import type { Metadata } from 'next';
import { AvatarApp } from '../../components/AvatarApp';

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

export default function DashboardPage() {
  return (
    <AvatarApp
      initialRoute="dashboard"
      initialDashboardTab="overview"
    />
  );
}
