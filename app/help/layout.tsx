/**
 * [LAYER: UI]
 *
 * Shared chrome for `/help` — same header/footer/breadcrumb pattern as
 * `/legal/*` so public pages feel consistent. Server component.
 */

import Link from 'next/link';
import { JsonLd } from '../../components/seo/JsonLd';
import { Footer } from '../../components/Footer';

const LD_JSON = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': 'https://galx.ai/help#webpage',
  url: 'https://galx.ai/help',
  name: 'galx.ai — Help & FAQ',
  isPartOf: { '@id': 'https://galx.ai/#website' },
  inLanguage: 'en-US',
};

export default function HelpLayout({ children }: { children: React.ReactNode }) {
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

          <nav className="hidden md:flex items-center gap-1" aria-label="Header">
            <Link
              href="/discovery"
              className="text-sm font-semibold rounded-lg px-3 py-2 text-slate-300 hover:text-white hover:bg-slate-900 transition-colors"
            >
              Gallery
            </Link>
            <Link
              href="/onboarding/free/overview"
              className="text-sm font-bold rounded-lg px-4 py-2 bg-[#05cc47] hover:bg-[#00e59b] text-black transition-colors"
            >
              Get Started
            </Link>
          </nav>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {children}
      </main>

      <Footer />
    </div>
  );
}
