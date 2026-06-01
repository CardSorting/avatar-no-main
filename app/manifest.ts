/**
 * [LAYER: INFRASTRUCTURE]
 *
 * `/manifest.webmanifest` for PWA installability. Served automatically
 * by Next.js App Router.
 */

import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'galx.ai — Avatar Forge Studio',
    short_name: 'galx.ai',
    description:
      'Design and generate AI avatars, browse the community gallery, and remix visual styles instantly.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0f172a',
    theme_color: '#0f172a',
    orientation: 'portrait-primary',
    lang: 'en-US',
    categories: ['productivity', 'photo', 'creativity', 'social'],
    icons: [
      {
        src: '/favicon.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/favicon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
