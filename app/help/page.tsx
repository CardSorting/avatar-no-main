/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Public, server-rendered help / FAQ page. Search engines can index this;
 * users get a clean answer page instead of an empty anchor jump.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '../../components/seo/JsonLd';

const TITLE = 'Help & FAQ';
const DESCRIPTION =
  'Answers to common galx.ai questions — accounts, plans, generation limits, content rights, and troubleshooting.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/help' },
  robots: { index: true, follow: true },
  openGraph: {
    title: `${TITLE} · galx.ai`,
    description: DESCRIPTION,
    url: '/help',
    type: 'website',
  },
};

const FAQ_GROUPS = [
  {
    heading: 'Getting started',
    items: [
      {
        q: 'How do I create an avatar?',
        a: 'Sign up for a free account and open the Forge. Pick a base style, tweak traits, write a prompt, and press Generate. Your avatar is saved to your Library automatically.',
      },
      {
        q: 'Do I need a credit card to sign up?',
        a: 'No. The Free plan works without a card. You only need to add a payment method when you upgrade to Creator or Studio.',
      },
    ],
  },
  {
    heading: 'Plans and billing',
    items: [
      {
        q: 'What are the differences between plans?',
        a: 'Free is great for trying galx.ai. Creator ($19/mo) raises your generation limit, unlocks faster queues, and gives priority access to new styles. Studio ($49/mo) is built for power users: maximum concurrency, batch jobs, and full commercial usage rights. See /onboarding for a side-by-side comparison.',
      },
      {
        q: 'How do credits work?',
        a: 'Each avatar generation costs 1 credit. Higher resolutions and longer batches cost more. Unused credits roll over month to month for paid plans; free-tier credits reset monthly.',
      },
      {
        q: 'Can I cancel anytime?',
        a: 'Yes — open Billing in the dashboard sidebar and click Cancel plan. You keep paid access until the end of the current period.',
      },
    ],
  },
  {
    heading: 'Community gallery',
    items: [
      {
        q: 'Are public posts really public?',
        a: 'Yes. Anything you post to the community gallery is visible to anyone on the web. If you want to keep work private, save it to your Library instead.',
      },
      {
        q: 'How does Remix work?',
        a: 'Click Remix on any community post to copy its prompt into your own forge. The original creator is credited and the prompt is private to you until you choose to publish.',
      },
    ],
  },
  {
    heading: 'Account and data',
    items: [
      {
        q: 'How do I delete my account?',
        a: 'Email support@galx.ai from the address on your account. We will remove your profile, posts, and personal data within 30 days; backups are overwritten within 90 days.',
      },
      {
        q: 'Who owns the avatars I generate?',
        a: 'You do. Read the Terms of Service for the full breakdown — paid plans include commercial rights; the free tier is for personal use.',
      },
    ],
  },
];

// Build a flat Q&A list for the FAQPage JSON-LD below.
const ALL_QUESTIONS = FAQ_GROUPS.flatMap((g) => g.items);

export default function HelpPage() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: ALL_QUESTIONS.map(({ q, a }) => ({
            '@type': 'Question',
            name: q,
            acceptedAnswer: { '@type': 'Answer', text: a },
          })),
        }}
      />

      <header className="mb-10 border-b border-slate-900 pb-8">
        <nav
          className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-wider text-slate-500 mb-6 uppercase"
          aria-label="Breadcrumb"
        >
          <Link href="/" className="hover:text-[#00e59b] transition-colors">
            Home
          </Link>
          <span className="text-slate-800">/</span>
          <span className="text-slate-300">Help</span>
        </nav>

        <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
          Help & FAQ
        </h1>
        <p className="text-sm text-slate-400 max-w-2xl leading-relaxed mt-2">
          Answers to the questions we hear most often. If you can&rsquo;t
          find what you need, email{' '}
          <a
            href="mailto:support@galx.ai"
            className="text-[#00e59b] underline"
          >
            support@galx.ai
          </a>
          .
        </p>
      </header>

      <div className="max-w-3xl space-y-12">
        {FAQ_GROUPS.map((group) => (
          <section key={group.heading}>
            <h2 className="text-xs font-mono font-extrabold uppercase tracking-widest text-[#00e59b] mb-4">
              {group.heading}
            </h2>
            <dl className="space-y-6">
              {group.items.map(({ q, a }) => (
                <div key={q}>
                  <dt className="text-base font-bold text-white">{q}</dt>
                  <dd className="mt-1.5 text-sm text-slate-300 leading-relaxed">
                    {a}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}

        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-300">
          <h2 className="text-base font-bold text-white">Still stuck?</h2>
          <p className="mt-2 leading-relaxed">
            We read every email. Reach out at{' '}
            <a href="mailto:support@galx.ai" className="text-[#00e59b] underline">
              support@galx.ai
            </a>{' '}
            and a real human will get back to you within one business day.
          </p>
        </section>
      </div>
    </>
  );
}
