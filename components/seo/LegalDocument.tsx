/**
 * [LAYER: UI]
 *
 * Shared typography for legal documents. Renders an H1, optional
 * "last updated" stamp, and a long-form article with consistent
 * prose styling. Server component — no client JS shipped.
 */

import { JsonLd } from './JsonLd';

interface LegalDocumentProps {
  title: string;
  description: string;
  canonicalPath: string;
  lastUpdated: string; // ISO date, e.g. "2026-05-31"
  effectiveDate: string;
  children: React.ReactNode;
}

export function LegalDocument({
  title,
  description,
  canonicalPath,
  lastUpdated,
  effectiveDate,
  children,
}: LegalDocumentProps) {
  return (
    <article className="max-w-3xl">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'PrivacyPolicy', // overridden by individual pages if needed
          '@id': `https://galx.ai${canonicalPath}#document`,
          url: `https://galx.ai${canonicalPath}`,
          name: title,
          description,
          inLanguage: 'en-US',
          isPartOf: { '@id': 'https://galx.ai/#website' },
          dateModified: lastUpdated,
          dateCreated: effectiveDate,
          publisher: { '@id': 'https://galx.ai/#organization' },
        }}
      />

      <header className="mb-8 border-b border-slate-900 pb-6">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
          {title}
        </h1>
        <p className="text-sm text-slate-400 leading-relaxed mt-3 max-w-2xl">
          {description}
        </p>
        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[11px] font-mono uppercase tracking-wider text-slate-500">
          <div>
            <dt className="inline">Effective&nbsp;</dt>
            <dd className="inline text-slate-300">{effectiveDate}</dd>
          </div>
          <div>
            <dt className="inline">Last&nbsp;updated&nbsp;</dt>
            <dd className="inline text-slate-300">
              <time dateTime={lastUpdated}>{lastUpdated}</time>
            </dd>
          </div>
        </dl>
      </header>

      <div className="legal-prose text-slate-200">{children}</div>
    </article>
  );
}
