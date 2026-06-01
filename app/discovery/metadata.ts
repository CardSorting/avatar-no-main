/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Per-route metadata for the public community gallery. The page itself
 * remains a client component (interactive search, infinite scroll, like
 * toggles) so we keep metadata in a sibling `metadata.ts` and the
 * runtime page in `page.tsx`. This split is the canonical Next.js
 * pattern for client-only pages that still need crawlable metadata.
 */

import type { Metadata } from 'next';

const TITLE = 'Community Gallery — AI Avatars';
const DESCRIPTION =
  'Explore community-generated AI avatars, browse by category (Cyberpunk, Anime, 3D Art, Watercolor, Fantasy), like, save, and remix prompts directly into your own forge.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    'AI avatar gallery',
    'AI art community',
    'community avatars',
    'avatar inspiration',
    'AI character art',
    'remix AI avatars',
  ],
  alternates: { canonical: '/discovery' },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: '/discovery',
    type: 'website',
  },
  twitter: {
    title: TITLE,
    description: DESCRIPTION,
  },
};
