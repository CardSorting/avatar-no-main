/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Server-component layout for `/billing/success`. The page itself is a
 * client component (auto-redirects after 2.5s), so it cannot export
 * `metadata`. This layout hosts the SEO metadata instead.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Payment Received',
  description:
    'Your galx.ai payment was received. Redirecting to your billing dashboard.',
  alternates: { canonical: '/billing/success' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false, noarchive: true },
  },
};

export default function BillingSuccessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
