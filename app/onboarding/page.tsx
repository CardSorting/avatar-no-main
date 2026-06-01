import { AvatarApp, OnboardingTargetTab } from '../../components/AvatarApp';
import { SubscriptionTier } from '../../src/domain/models/UserProfile';

interface OnboardingPageProps {
  searchParams: Promise<{
    plan?: string;
    target?: string;
    login?: string;
  }>;
}

const isSubscriptionTier = (value: string | undefined): value is SubscriptionTier =>
  value === 'free' || value === 'creator' || value === 'studio';

const isOnboardingTargetTab = (value: string | undefined): value is OnboardingTargetTab =>
  value === 'overview' || value === 'forge';

export default async function OnboardingPage({ searchParams }: OnboardingPageProps) {
  const { plan, target, login } = await searchParams;

  return (
    <AvatarApp
      initialRoute="onboarding"
      initialOnboardingTier={isSubscriptionTier(plan) ? plan : 'free'}
      initialOnboardingTargetTab={isOnboardingTargetTab(target) ? target : 'overview'}
      initialOnboardingLogin={login === 'true'}
    />
  );
}
