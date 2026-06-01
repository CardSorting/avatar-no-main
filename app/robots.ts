/**
 * [LAYER: INFRASTRUCTURE]
 *
 * `/robots.txt`. Allows crawling of public marketing pages and
 * explicitly blocks the auth / dashboard / billing surfaces that
 * should never be indexed.
 *
 * Next.js App Router serves this at `/robots.txt` automatically.
 */

import type { MetadataRoute } from 'next';

const SITE_URL =
  (process.env.NEXT_PUBLIC_SITE_URL || 'https://galx.ai').replace(/\/+$/, '');

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/'],
        disallow: [
          '/api/',
          '/dashboard',
          '/dashboard/*',
          '/login',
          '/onboarding',
          '/onboarding/*',
          '/billing/success',
          '/billing/cancel',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
