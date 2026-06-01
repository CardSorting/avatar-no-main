/**
 * [LAYER: INFRASTRUCTURE]
 *
 * `/dashboard/forge` route. Per-route metadata is declared inline so it
 * is always picked up. `robots: { index: false }` — auth-only screen.
 */

import type { Metadata } from 'next';
import { AvatarApp } from '../../../components/AvatarApp';
import { GenerationRealtime } from '../../../components/realtime/GenerationRealtime';

export const metadata: Metadata = {
  title: 'Forge — Create AI Avatars',
  description:
    'Design and generate AI avatars in the galx.ai forge. Mix traits, write prompts, and ship unique characters in seconds.',
  alternates: { canonical: '/dashboard/forge' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
  openGraph: {
    title: 'Forge · galx.ai',
    description: 'Design and generate AI avatars.',
    url: '/dashboard/forge',
    type: 'website',
  },
};

export default function ForgePage() {
  return (
    <>
      {/* Tiny realtime client component; the page itself stays a Server Component. */}
      <GenerationRealtime />
      <AvatarApp
        initialRoute="dashboard"
        initialDashboardTab="forge"
      />
    </>
  );
}
