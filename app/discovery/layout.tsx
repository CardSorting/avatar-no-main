/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Server-component layout for `/discovery`. The page itself is a client
 * component (interactive search, infinite scroll, like toggles), so it
 * cannot export `metadata`. This layout wraps the page and owns the
 * SEO metadata instead — the canonical pattern for "client page that
 * still needs crawlable metadata" in Next.js App Router.
 *
 * Note: the layout does not render any extra chrome; the page renders
 * its own full-page shell (header / hero / grid / footer). The layout
 * exists purely to host the metadata export.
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

export default function DiscoveryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
