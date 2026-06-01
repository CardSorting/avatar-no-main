/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Per-route metadata for `/dashboard/forge`.
 */

import type { Metadata } from 'next';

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
