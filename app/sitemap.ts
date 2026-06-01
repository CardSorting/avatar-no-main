/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Dynamic `/sitemap.xml`. Lists every public, crawlable route with
 * `changeFrequency` and `priority` hints. Authenticated routes
 * (`/dashboard/*`, `/onboarding/*`, `/login`, `/billing/*`) are omitted
 * because they are gated and `noindex` anyway.
 *
 * Next.js 15+ App Router serves this file at `/sitemap.xml` automatically.
 */

import type { MetadataRoute } from 'next';

const SITE_URL =
  (process.env.NEXT_PUBLIC_SITE_URL || 'https://galx.ai').replace(/\/+$/, '');

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const lastMonth = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  return [
    {
      url: `${SITE_URL}/`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/discovery`,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/help`,
      lastModified: lastMonth,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${SITE_URL}/legal`,
      lastModified: lastMonth,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${SITE_URL}/legal/privacy`,
      lastModified: lastMonth,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/legal/terms`,
      lastModified: lastMonth,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/legal/cookies`,
      lastModified: lastMonth,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];
}
