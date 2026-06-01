/**
 * [LAYER: INFRASTRUCTURE]
 */
'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { CloudflareAdapter } from '../src/infrastructure/CloudflareAdapter';
import { StorageAdapter } from '../src/infrastructure/StorageAdapter';
import { useAvatarStudio } from '../src/ui/hooks/useAvatarStudio';
import { useCommunityFeedActions } from '../src/ui/hooks/useCommunityFeedActions';
import { SubscriptionTier } from '../src/domain/models/UserProfile';
import { auth } from '../src/infrastructure/firebase';
import { signOut } from 'firebase/auth';
import { loadWorkspaceProfile } from '../src/infrastructure/userProfile';
import { useFirebaseSession } from '../src/ui/hooks/useFirebaseSession';

import { IdeationStep } from './steps/IdeationStep';
import { EditorStep } from './steps/EditorStep';
import { CollectionStep } from './steps/CollectionStep';
import { SaaSStep } from './steps/SaaSStep';
import { LandingPage } from './saas/LandingPage';
import { OnboardingFlow } from './saas/OnboardingFlow';
import { OverviewPage } from './saas/OverviewPage';
import { DashboardHeader } from './DashboardHeader';
import { DashboardSidebar } from './DashboardSidebar';

import { ShieldAlert } from 'lucide-react';

const aiService = new CloudflareAdapter();
const storageService = new StorageAdapter();

export type AppRoute = 'landing' | 'onboarding' | 'dashboard';
export type DashboardTab = 'overview' | 'forge' | 'library' | 'billing';
export type OnboardingTargetTab = 'overview' | 'forge';

const dashboardPath = (tab: DashboardTab): string =>
  tab === 'overview' ? '/dashboard' : `/dashboard/${tab}`;

interface AvatarAppProps {
  initialRoute?: AppRoute;
  initialDashboardTab?: DashboardTab;
  initialOnboardingTargetTab?: OnboardingTargetTab;
  initialOnboardingTier?: SubscriptionTier;
  initialOnboardingLogin?: boolean;
}

export function AvatarApp({
  initialRoute = 'landing',
  initialDashboardTab = 'overview',
  initialOnboardingTargetTab = 'overview',
  initialOnboardingTier = 'free',
  initialOnboardingLogin = false,
}: AvatarAppProps) {
  const router = useRouter();
  const { state, selectedAvatar, traits, actions, evolutionState, getTraitsByCategory } =
    useAvatarStudio(aiService, storageService);

  const { authReady, user, profile, isAuthenticated, requiresOnboarding } = useFirebaseSession();

  const [route, setRoute] = useState<AppRoute>(initialRoute);
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>(initialDashboardTab);
  const [isEditingAvatar, setIsEditingAvatar] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [onboardingTargetTab, setOnboardingTargetTab] =
    useState<OnboardingTargetTab>(initialOnboardingTargetTab);
  const [onboardingLogin, setOnboardingLogin] = useState(initialOnboardingLogin);

  const saasDisplayState = useMemo(
    () => ({
      subscription: {
        tier: state.tier,
        planName:
          state.tier === 'free'
            ? 'Free Starter'
            : state.tier === 'creator'
              ? 'Premium Creator'
              : 'Pro Studio',
        creditsRemaining: state.creditsRemaining,
        creditsLimit: state.creditsLimit,
        priceMonthly: state.tier === 'free' ? 0 : state.tier === 'creator' ? 19 : 49,
        status: 'active' as const,
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
        autoRenew: true,
      },
      transactions: state.transactions || [],
      invoices: state.invoices || [],
      selectedModel: state.selectedModel,
    }),
    [
      state.tier,
      state.creditsRemaining,
      state.creditsLimit,
      state.selectedModel,
      state.transactions,
      state.invoices,
    ]
  );

  const activeWorkspaceName = profile?.workspaceName || 'Creator';
  const activeEmail = profile?.email || '';

  const { shareToFeed } = useCommunityFeedActions(
    activeWorkspaceName,
    saasDisplayState.subscription.planName,
    () => {
      alert('✨ Avatar design shared successfully to the Community Explore Feed!');
    },
    (errorMsg) => {
      alert(`⚠️ ${errorMsg}`);
    }
  );

  const prevAvatarIdRef = useRef<string | null>(null);

  useEffect(() => {
    setRoute(initialRoute);
    setDashboardTab(initialDashboardTab);
    setOnboardingTargetTab(initialOnboardingTargetTab);
    setOnboardingLogin(initialOnboardingLogin);
    setIsMobileMenuOpen(false);
    setIsEditingAvatar(false);
  }, [initialRoute, initialDashboardTab, initialOnboardingTargetTab, initialOnboardingLogin]);

  useEffect(() => {
    if (!authReady || !profile || !isAuthenticated) return;
    void actions.syncFromFirestore();
  }, [authReady, profile, isAuthenticated, actions]);

  useEffect(() => {
    if (!authReady) return;

    if (route === 'dashboard') {
      if (!isAuthenticated) {
        setRoute('landing');
        router.push('/');
        return;
      }
      if (requiresOnboarding) {
        setRoute('onboarding');
        router.push(`/onboarding/${initialOnboardingTier}/${onboardingTargetTab}`);
      }
    }
  }, [
    authReady,
    route,
    isAuthenticated,
    requiresOnboarding,
    router,
    initialOnboardingTier,
    onboardingTargetTab,
  ]);

  useEffect(() => {
    if (!authReady || route !== 'dashboard') return;
    if (!user) {
      setRoute('landing');
      router.push('/');
    }
  }, [authReady, route, user, router]);

  useEffect(() => {
    if (!authReady || route !== 'onboarding' || !profile) return;
    setRoute('dashboard');
    router.push(dashboardPath(onboardingTargetTab));
  }, [authReady, route, profile, router, onboardingTargetTab]);

  useEffect(() => {
    if (state.selectedAvatarId && state.selectedAvatarId !== prevAvatarIdRef.current) {
      if (dashboardTab === 'forge' || dashboardTab === 'overview') {
        setDashboardTab('library');
        setIsEditingAvatar(false);
        router.push(dashboardPath('library'));
      }
    }
    prevAvatarIdRef.current = state.selectedAvatarId;
  }, [state.selectedAvatarId, dashboardTab, router]);

  const handleStartOnboarding = (
    selectedTier: SubscriptionTier,
    targetTab: OnboardingTargetTab = 'overview',
    isLogin: boolean = false
  ) => {
    setOnboardingLogin(isLogin);
    setOnboardingTargetTab(targetTab);
    setRoute('onboarding');
    if (isLogin) {
      router.push('/login');
    } else {
      router.push(`/onboarding/${selectedTier}/${targetTab}`);
    }
  };

  const handleOnboardingComplete = async (_data?: {
    workspaceName: string;
    email: string;
    tier: SubscriptionTier;
    stylePreset: string;
    cardDetails?: { number: string; holder: string };
  }) => {
    if (user) {
      await loadWorkspaceProfile(user).catch(() => null);
    }
    await actions.syncFromFirestore();
    actions.setModel(state.selectedModel);
    setRoute('dashboard');
    setDashboardTab(onboardingTargetTab);
    router.push(dashboardPath(onboardingTargetTab));
  };

  const handleLogout = () => {
    signOut(auth).catch((e) => console.warn('Failed to sign out from Firebase Auth:', e));
    setRoute('landing');
    setDashboardTab('overview');
    setIsMobileMenuOpen(false);
    router.push('/');
  };

  const handleCollectionSelect = (id: string) => actions.selectAvatar(id);
  const handleQuickGenerate = (promptText: string) => {
    setDashboardTab('forge');
    router.push(dashboardPath('forge'));
    actions.generate(promptText);
  };

  const handleTabChange = (tabId: DashboardTab) => {
    setDashboardTab(tabId);
    setIsMobileMenuOpen(false);
    setIsEditingAvatar(false);
    router.push(dashboardPath(tabId));
  };

  const handleGoHome = () => {
    setRoute('landing');
    setDashboardTab('overview');
    setIsMobileMenuOpen(false);
    router.push('/');
  };

  if (route === 'landing') {
    return (
      <LandingPage
        onStartOnboarding={handleStartOnboarding}
        onQuickAccess={() => handleStartOnboarding('free', 'overview')}
        currentCredits={state.creditsRemaining}
        currentTier={saasDisplayState.subscription.planName}
      />
    );
  }

  if (route === 'onboarding') {
    if (authReady && profile) {
      return null;
    }

    return (
      <OnboardingFlow
        initialTier={initialOnboardingTier}
        initialIsSigningIn={onboardingLogin}
        onComplete={handleOnboardingComplete}
        onCancel={handleGoHome}
      />
    );
  }

  if (!authReady || !user || !profile) {
    return null;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-[#00e59b]/20">
      <DashboardHeader
        isMobileMenuOpen={isMobileMenuOpen}
        setIsMobileMenuOpen={setIsMobileMenuOpen}
        dashboardTab={dashboardTab}
        onTabChange={handleTabChange}
        creditsRemaining={state.creditsRemaining}
        creditsLimit={state.creditsLimit}
        tier={state.tier}
        selectedModel={state.selectedModel}
        onSelectModel={actions.setModel}
        onGoHome={handleGoHome}
      />

      <div className="flex-1 w-full flex relative overflow-hidden">
        <DashboardSidebar
          workspaceName={activeWorkspaceName}
          email={activeEmail}
          planName={saasDisplayState.subscription.planName}
          dashboardTab={dashboardTab}
          onTabChange={handleTabChange}
          onLogout={handleLogout}
          isMobileMenuOpen={isMobileMenuOpen}
          setIsMobileMenuOpen={setIsMobileMenuOpen}
        />

        <main className="flex-1 overflow-y-auto px-4 sm:px-8 py-8 h-full bg-slate-950 scrollbar-thin">
          <div className="max-w-6xl mx-auto w-full">
            {dashboardTab === 'overview' && (
              <OverviewPage
                workspaceName={activeWorkspaceName}
                email={activeEmail}
                subscription={saasDisplayState.subscription}
                avatars={state.avatars}
                onNavigateTab={handleTabChange}
                onQuickGenerate={handleQuickGenerate}
                selectedModel={state.selectedModel}
                onSelectModel={actions.setModel}
              />
            )}
            {dashboardTab === 'forge' && (
              <IdeationStep
                onGenerate={(prompt) => actions.generate(prompt)}
                onBatchGenerate={(items) => actions.generateBatch(items)}
                isGenerating={state.loadingState === 'generating' || state.loadingState === 'batching'}
              />
            )}
            {dashboardTab === 'library' && (
              isEditingAvatar && selectedAvatar ? (
                <EditorStep
                  avatar={selectedAvatar}
                  state={{ ...state, saas: saasDisplayState } as any}
                  actions={actions as any}
                  onBackToLibrary={() => setIsEditingAvatar(false)}
                />
              ) : (
                <CollectionStep
                  avatars={state.avatars}
                  selectedAvatarId={state.selectedAvatarId}
                  onSelect={handleCollectionSelect}
                  onDeleteAll={actions.deleteAll}
                  onDeleteAvatar={actions.deleteAvatar}
                  onNavigateToEditor={() => setIsEditingAvatar(true)}
                  onUpdateAvatar={actions.updateAvatar}
                  onShareToFeed={shareToFeed}
                />
              )
            )}
            {dashboardTab === 'billing' && (
              <SaaSStep
                saas={saasDisplayState}
                avatarsCount={state.avatars.length}
                actions={{
                  selectModel: actions.setModel,
                  changePlan: actions.changePlan,
                  topUpCredits: actions.topUpCredits,
                  resetToDefaults: actions.resetToDefaults,
                }}
              />
            )}
          </div>
        </main>
      </div>

      {state.error && (
        <div className="fixed bottom-6 right-6 max-w-sm bg-slate-900/95 border-2 border-red-500/30 text-slate-100 p-5 rounded-2xl shadow-2xl backdrop-blur-md z-[100] flex gap-3.5 leading-normal text-xs items-start">
          <div className="text-red-500 w-5 h-5 mt-0.5 shrink-0 flex items-center justify-center">
            <ShieldAlert className="w-5 h-5 shrink-0" />
          </div>
          <div className="flex-1 space-y-3">
            <div>
              <strong className="text-xs font-bold text-red-200 block uppercase font-mono tracking-wider">Operation Restrained</strong>
              <p className="text-slate-400 mt-1">{state.error}</p>
            </div>
            <div className="flex gap-4 items-center font-mono">
              <button onClick={actions.dismissError} className="text-slate-200 hover:text-white transition font-bold text-[10px] uppercase">Dismiss</button>
              <button
                onClick={() => { actions.dismissError(); handleTabChange('billing'); }}
                className="text-[#00e59b] hover:text-emerald-300 font-bold transition text-[10px] uppercase tracking-wider"
              >
                Upgrade Plan Credits →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
