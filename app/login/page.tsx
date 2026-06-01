/**
 * [LAYER: INFRASTRUCTURE]
 *
 * `/login` route. Renders the `<AvatarApp>` onboarding shell in login
 * mode. Per-route metadata is declared inline so it is always picked up
 * regardless of Next.js metadata-resolution quirks for sibling files.
 *
 * `robots: { index: false }` — auth screens are noindex.
 */

import type { Metadata } from 'next';
import { AvatarApp } from '../../components/AvatarApp';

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

export default function LoginPage() {
  return (
    <AvatarApp
      initialRoute="onboarding"
      initialOnboardingLogin={true}
    />
  );
}
