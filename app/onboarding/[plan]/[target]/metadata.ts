/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Per-route metadata for `/onboarding/[plan]/[target]`. The page itself
 * is a server component that normalizes the params and delegates to the
 * shared `<AvatarApp>` shell. The dynamic `generateMetadata` reads
 * `params` (a Promise in Next 15+) so search engines and social cards
 * see a per-tier title and description.
 */

import type { Metadata } from 'next';

const PLAN_META: Record<
  string,
  { title: string; description: string }
> = {
  free: {
    title: 'Get Started — Free Plan',
    description:
      'Start forging AI avatars for free on galx.ai. 50 generations per month, social gallery access, and instant remix — no credit card required.',
  },
  creator: {
    title: 'Creator Plan — $19/mo',
    description:
      'Upgrade to galx.ai Creator for higher generation limits, faster queues, and priority access to new AI styles.',
  },
  studio: {
    title: 'Studio Plan — $49/mo',
    description:
      'Unlock the galx.ai Studio plan: maximum generation capacity, batch jobs, and full commercial usage rights.',
  },
};

const TARGET_META: Record<string, string> = {
  overview: 'See what your plan includes and start forging.',
  forge: 'Skip ahead to the forge and start creating right away.',
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ plan: string; target: string }>;
}): Promise<Metadata> {
  const { plan, target } = await params;

  const planMeta =
    PLAN_META[plan] ?? {
      title: 'Get Started',
      description: 'Choose a plan and start forging AI avatars on galx.ai.',
    };
  const targetBlurb = TARGET_META[target] ?? '';

  const description = targetBlurb
    ? `${planMeta.description} ${targetBlurb}`
    : planMeta.description;

  return {
    title: planMeta.title,
    description,
    alternates: { canonical: `/onboarding/${plan}/${target}` },
    robots: {
      index: false,
      follow: false,
      googleBot: { index: false, follow: false },
    },
    openGraph: {
      title: planMeta.title,
      description,
      url: `/onboarding/${plan}/${target}`,
      type: 'website',
    },
  };
}
