/**
 * [LAYER: INFRASTRUCTURE]
 *
 * `/onboarding/[plan]/[target]` route. Server component that normalizes
 * the params and delegates to the shared `<AvatarApp>` shell. The
 * dynamic `generateMetadata` reads `params` (a Promise in Next 15+) so
 * search engines and social cards see a per-tier title and description.
 *
 * `robots: { index: false }` — onboarding is auth-only and not for
 * search engines to index.
 */

import type { Metadata } from 'next';
import { AvatarApp, OnboardingTargetTab } from '@/components/AvatarApp';
import { SubscriptionTier } from '@/src/domain/models/UserProfile';

const STATIC_PLANS = ['free', 'creator', 'studio'] as const;
const STATIC_TARGETS = ['overview', 'forge'] as const;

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

const isSubscriptionTier = (value: string | undefined): value is SubscriptionTier =>
  value === 'free' || value === 'creator' || value === 'studio';

const isOnboardingTargetTab = (value: string | undefined): value is OnboardingTargetTab =>
  value === 'overview' || value === 'forge';

export const dynamicParams = false;

export function generateStaticParams() {
  return STATIC_PLANS.flatMap((plan) =>
    STATIC_TARGETS.map((target) => ({
      plan,
      target,
    }))
  );
}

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

interface OnboardingPlanPageProps {
  params: Promise<{
    plan: string;
    target: string;
  }>;
}

export default async function OnboardingPlanPage({ params }: OnboardingPlanPageProps) {
  const { plan, target } = await params;

  const planValid = isSubscriptionTier(plan);
  const targetValid = isOnboardingTargetTab(target);
  const cleanPlan = planValid ? plan : 'free';
  const cleanTarget = targetValid ? target : 'overview';

  return (
    <AvatarApp
      initialRoute="onboarding"
      initialOnboardingTier={cleanPlan}
      initialOnboardingTargetTab={cleanTarget}
      initialOnboardingLogin={false}
    />
  );
}
