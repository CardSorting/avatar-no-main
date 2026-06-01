/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Per-route metadata for `/`. The title template in the root layout renders
 * `… · galx.ai`; we override `title` here with a unique string for the home
 * page. JSON-LD (Organization + WebSite + SoftwareApplication) lives below
 * so search engines can index the product properly.
 */

import type { Metadata } from 'next';
import { AvatarApp } from '../components/AvatarApp';
import { JsonLd } from '../components/seo/JsonLd';

const TITLE = 'galx.ai — AI Avatar Creator & Social Showroom';
const DESCRIPTION =
  'Design unique AI avatars, follow community drops, and remix visual styles instantly. galx.ai is an Instagram-style AI avatar studio powered by Cloudflare Workers AI.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    'AI avatar creator',
    'AI avatar generator',
    'AI character design',
    'text to avatar',
    'avatar forge',
    'social avatar showroom',
    'Cloudflare Workers AI',
    'galx.ai',
  ],
  alternates: { canonical: '/' },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: '/',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
  },
};

const HOME_LD_JSON = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': 'https://galx.ai/#organization',
      name: 'galx.ai',
      url: 'https://galx.ai',
      logo: 'https://galx.ai/favicon.png',
      sameAs: [
        'https://twitter.com/galxai',
        'https://github.com/galx-ai',
        'https://discord.com/invite/galxai',
        'https://youtube.com/@galxai',
      ],
    },
    {
      '@type': 'WebSite',
      '@id': 'https://galx.ai/#website',
      url: 'https://galx.ai',
      name: 'galx.ai',
      inLanguage: 'en-US',
      publisher: { '@id': 'https://galx.ai/#organization' },
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: 'https://galx.ai/discovery?q={search_term_string}',
        },
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'SoftwareApplication',
      name: 'galx.ai Avatar Forge',
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'Web',
      description: DESCRIPTION,
      url: 'https://galx.ai',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
        description: 'Free tier available; paid Creator and Studio plans',
      },
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <JsonLd data={HOME_LD_JSON} />
      <AvatarApp initialRoute="landing" />
    </>
  );
}
