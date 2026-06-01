'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function OnboardingRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const plan = searchParams.get('plan');
    const target = searchParams.get('target');
    const login = searchParams.get('login');

    if (login === 'true') {
      router.replace('/login');
      return;
    }

    const cleanPlan = plan === 'free' || plan === 'creator' || plan === 'studio' ? plan : 'free';
    const cleanTarget = target === 'overview' || target === 'forge' ? target : 'overview';

    router.replace(`/onboarding/${cleanPlan}/${cleanTarget}`);
  }, [router, searchParams]);

  return null;
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={null}>
      <OnboardingRedirect />
    </Suspense>
  );
}
