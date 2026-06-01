import { redirect } from 'next/navigation';

interface OnboardingPageProps {
  searchParams: Promise<{
    plan?: string;
    target?: string;
    login?: string;
  }>;
}

export default async function OnboardingPage({ searchParams }: OnboardingPageProps) {
  const { plan, target, login } = await searchParams;

  if (login === 'true') {
    redirect('/login');
  }

  const cleanPlan = plan === 'free' || plan === 'creator' || plan === 'studio' ? plan : 'free';
  const cleanTarget = target === 'overview' || target === 'forge' ? target : 'overview';

  redirect(`/onboarding/${cleanPlan}/${cleanTarget}`);
}
