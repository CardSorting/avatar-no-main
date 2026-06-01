/**
 * [LAYER: UI]
 *
 * Shared layout for `/legal/*` pages. Renders a minimal, SEO-friendly
 * chrome — sticky header with document links, breadcrumb, and the global
 * footer. Each page renders its own <h1> so headings are unique.
 *
 * Server component — no client JS shipped.
 */

import Link from 'next/link';
import { JsonLd } from '../../components/seo/JsonLd';
import { Footer } from '../../components/Footer';
import './legal.css';

const SECTIONS = [
  { slug: 'privacy', title: 'Privacy Policy' },
  { slug: 'terms', title: 'Terms of Service' },
  { slug: 'cookies', title: 'Cookie Policy' },
] as const;

export type LegalSlug = (typeof SECTIONS)[number]['slug'];

export function isLegalSlug(value: string): value is LegalSlug {
  return (SECTIONS as readonly { slug: string }[]).some((s) => s.slug === value);
}

export function getLegalSection(slug: string) {
  return SECTIONS.find((s) => s.slug === slug);
}

const LD_JSON = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': 'https://galx.ai/legal#webpage',
      url: 'https://galx.ai/legal',
      name: 'galx.ai — Legal Center',
      isPartOf: { '@id': 'https://galx.ai/#website' },
      inLanguage: 'en-US',
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: 'https://galx.ai',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Legal',
          item: 'https://galx.ai/legal',
        },
      ],
    },
  ],
};

export default function LegalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <JsonLd data={LD_JSON} />

      <header className="border-b border-slate-800 bg-slate-950/95 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 border border-[#00e59b]/30 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] fill-[#00e59b]">
                <path d="M19.3 2.5h-5.2l-.4.4-2.8 5.3H7.3v3.6h5.8l-5.3 10v1.7h5.2l.4-.4 2.8-5.3h3.6v-3.6h-5.8l5.3-10V2.5z" />
              </svg>
            </div>
            <span className="font-bold text-xl tracking-tight text-white">
              galx<span className="text-[#00e59b]">/</span>art
            </span>
          </Link>

          <nav
            className="hidden md:flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/60 p-1"
            aria-label="Legal navigation"
          >
            {SECTIONS.map((s) => (
              <Link
                key={s.slug}
                href={`/legal/${s.slug}`}
                className="text-sm font-semibold rounded-lg px-3 py-2 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              >
                {s.title}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <nav
        className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6"
        aria-label="Breadcrumb"
      >
        <ol className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-wider text-slate-500 uppercase">
          <li>
            <Link href="/" className="hover:text-[#00e59b] transition-colors">
              Home
            </Link>
          </li>
          <li className="text-slate-800">/</li>
          <li>
            <Link
              href="/legal"
              className="hover:text-[#00e59b] transition-colors"
            >
              Legal
            </Link>
          </li>
        </ol>
      </nav>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {children}
      </main>

      <Footer />
    </div>
  );
}
