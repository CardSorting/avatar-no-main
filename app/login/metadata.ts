/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Per-route metadata for `/login`. Auth screens are noindex so search
 * engines do not surface the login form or treat it as duplicate content.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Log In',
  description: 'Sign in to galx.ai to continue forging AI avatars.',
  alternates: { canonical: '/login' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
  openGraph: {
    title: 'Log In · galx.ai',
    description: 'Sign in to galx.ai.',
    url: '/login',
    type: 'website',
  },
};
