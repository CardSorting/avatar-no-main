import { AvatarApp, OnboardingTargetTab } from '../../../../components/AvatarApp';
import { SubscriptionTier } from '../../../../src/domain/models/UserProfile';

interface OnboardingPlanPageProps {
  params: Promise<{
    plan: string;
    target: string;
  }>;
}

const isSubscriptionTier = (value: string | undefined): value is SubscriptionTier =>
  value === 'free' || value === 'creator' || value === 'studio';

const isOnboardingTargetTab = (value: string | undefined): value is OnboardingTargetTab =>
  value === 'overview' || value === 'forge';

export default async function OnboardingPlanPage({ params }: OnboardingPlanPageProps) {
  const { plan, target } = await params;

  return (
    <AvatarApp
      initialRoute="onboarding"
      initialOnboardingTier={isSubscriptionTier(plan) ? plan : 'free'}
      initialOnboardingTargetTab={isOnboardingTargetTab(target) ? target : 'overview'}
      initialOnboardingLogin={false}
    />
  );
}
