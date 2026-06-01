/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Metadata for `/onboarding` (the legacy query-string entry point that
 * redirects to `/onboarding/[plan]/[target]`). Treat as noindex so it
 * does not appear as a duplicate of the canonical plan/target route.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Get Started',
  description: 'Choose a galx.ai plan and start forging AI avatars.',
  alternates: { canonical: '/onboarding/free/overview' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};
