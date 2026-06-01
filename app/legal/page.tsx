/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Canonical landing for the legal section. Lists the three policy
 * documents with one-line summaries; deep-links go to `/legal/[slug]`.
 *
 * The sibling `layout.tsx` provides the page chrome (header, breadcrumb,
 * footer, JSON-LD). This page owns the H1 so it isn't duplicated when
 * you visit a sub-document.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '../../components/seo/JsonLd';

export const metadata: Metadata = {
  title: 'Legal Center',
  description:
    'galx.ai legal documents: privacy policy, terms of service, and cookie policy.',
  alternates: { canonical: '/legal' },
  openGraph: {
    title: 'Legal Center · galx.ai',
    description: 'galx.ai privacy, terms, and cookie policy.',
    url: '/legal',
    type: 'website',
  },
};

const DOCUMENTS = [
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    summary:
      'What we collect, how we use it, and the choices you have over your data.',
  },
  {
    slug: 'terms',
    title: 'Terms of Service',
    summary:
      'The rules that govern your use of galx.ai, including plans, content rights, and acceptable use.',
  },
  {
    slug: 'cookies',
    title: 'Cookie Policy',
    summary:
      'How we use cookies and similar technologies for auth, analytics, and personalization.',
  },
] as const;

export default function LegalIndexPage() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'galx.ai Legal Documents',
          itemListElement: DOCUMENTS.map((doc, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: doc.title,
            url: `https://galx.ai/legal/${doc.slug}`,
          })),
        }}
      />

      <header className="mb-10 border-b border-slate-900 pb-8">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
          Legal Center
        </h1>
        <p className="text-sm text-slate-400 max-w-2xl leading-relaxed mt-2">
          Plain-language summaries of the policies that govern your use of
          galx.ai. Select a document below to read it in full.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        {DOCUMENTS.map((doc) => (
          <Link
            key={doc.slug}
            href={`/legal/${doc.slug}`}
            className="block rounded-2xl border border-slate-800 bg-slate-900/60 p-5 hover:border-slate-700 transition"
          >
            <h2 className="text-base font-bold text-white">{doc.title}</h2>
            <p className="text-sm text-slate-400 mt-2 leading-relaxed">
              {doc.summary}
            </p>
            <span className="inline-block mt-4 text-xs font-mono font-bold uppercase tracking-wider text-[#00e59b]">
              Read document →
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
