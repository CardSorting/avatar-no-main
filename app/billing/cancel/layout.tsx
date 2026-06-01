/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Server-component layout for `/billing/cancel`. The page itself is a
 * client component (Link-based retry CTA), so it cannot export
 * `metadata`. This layout hosts the SEO metadata instead.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Checkout Canceled',
  description:
    'Your galx.ai checkout was canceled. No charges were made. Restart whenever you are ready.',
  alternates: { canonical: '/billing/cancel' },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false, noarchive: true },
  },
};

export default function BillingCancelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
