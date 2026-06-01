/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Per-route metadata for `/help`. Lives in a sibling `metadata.ts` so the
 * runtime page can stay focused on JSX and any future client component
 * children don't accidentally blow up the metadata export.
 */

import type { Metadata } from 'next';

const TITLE = 'Help & FAQ';
const DESCRIPTION =
  'Answers to common galx.ai questions — accounts, plans, generation limits, content rights, and troubleshooting.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/help' },
  robots: { index: true, follow: true },
  openGraph: {
    title: `${TITLE} · galx.ai`,
    description: DESCRIPTION,
    url: '/help',
    type: 'website',
  },
};
