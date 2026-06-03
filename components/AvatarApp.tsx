/**
 * [LAYER: INFRASTRUCTURE]
 */
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { StorageAdapter } from '../src/infrastructure/StorageAdapter';
import { useAvatarStudio } from '../src/ui/hooks/useAvatarStudio';
import { useCommunityFeedActions } from '../src/ui/hooks/useCommunityFeedActions';
import { SubscriptionTier } from '../src/domain/models/UserProfile';
import { auth } from '../src/infrastructure/firebase';
import { signOut } from 'firebase/auth';
import { loadWorkspaceProfile } from '../src/infrastructure/userProfile';
import { useFirebaseSession } from '../src/ui/hooks/useFirebaseSession';

import { IdeationStep } from './steps/IdeationStep';
import { CollectionStep } from './steps/CollectionStep';
import { SaaSStep } from './steps/SaaSStep';
import { LandingPage } from './saas/LandingPage';
import { OnboardingFlow } from './saas/OnboardingFlow';
import { OverviewPage } from './saas/OverviewPage';
import {
  getCollectionDetailPath,
  getAvatarsInCollection,
  getMaxStyleEditsPerBatch,
  normalizeAvatarLineage,
  resolveCollectionRootId,
  summarizeLibraryCollections,
} from '../src/ui/collectionPreviews';
import { getPlanConfig } from '../src/domain/models/UserProfile';
import type { BatchState } from '../src/infrastructure/batchApi';
import { DashboardHeader } from './DashboardHeader';
import { DashboardSidebar } from './DashboardSidebar';

import { ShieldAlert } from 'lucide-react';

const storageService = new StorageAdapter();

export type AppRoute = 'landing' | 'onboarding' | 'dashboard';
export type DashboardTab = 'overview' | 'forge' | 'collections' | 'billing';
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

  const { state, selectedAvatar, creditsPerEdit, traits, actions, evolutionState, getTraitsByCategory } =
    useAvatarStudio(storageService);

  const collectionStats = useMemo(
    () => summarizeLibraryCollections(normalizeAvatarLineage(state.avatars)),
    [state.avatars]
  );

  const forgeFocusAvatar = useMemo(() => {
    if (state.selectedAvatarId) {
      return state.avatars.find((avatar) => avatar.id === state.selectedAvatarId);
    }
    return state.avatars[0];
  }, [state.avatars, state.selectedAvatarId]);

  const planConfig = useMemo(() => getPlanConfig(state.tier), [state.tier]);

  const handleBatchTerminal = (batch?: BatchState) => {
    const { variantParentId } = actions.finishActiveBatch(batch);
    void actions.refreshLibrary();
    if (variantParentId && batch?.status === 'completed') {
      setCompletedVariantBatchParentId(variantParentId);
    }
  };

  const handleRunVariantBatch = () => {
    setCompletedVariantBatchParentId(null);
    void actions.runBatch();
  };

  const handleViewVariantCollection = (parentId: string) => {
    setCompletedVariantBatchParentId(null);
    setCollectionFocusAvatarId(parentId);
    router.push(`/dashboard/collections?collection=${encodeURIComponent(parentId)}`);
    handleTabChange('collections', { preserveCollectionFocus: true });
  };

  const { authReady, user, profile, isAuthenticated, requiresOnboarding } = useFirebaseSession();

  const [route, setRoute] = useState<AppRoute>(initialRoute);
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>(initialDashboardTab);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [collectionFocusAvatarId, setCollectionFocusAvatarId] = useState<string | null>(null);
  const [completedVariantBatchParentId, setCompletedVariantBatchParentId] = useState<
    string | null
  >(null);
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

  const { shareToFeed, shareCollectionToDiscover } = useCommunityFeedActions(
    activeWorkspaceName,
    saasDisplayState.subscription.planName,
    (message) => {
      alert(`✨ ${message}`);
    },
    (errorMsg) => {
      alert(`⚠️ ${errorMsg}`);
    }
  );

  useEffect(() => {
    setRoute(initialRoute);
    setDashboardTab(initialDashboardTab);
    setOnboardingTargetTab(initialOnboardingTargetTab);
    setOnboardingLogin(initialOnboardingLogin);
    setIsMobileMenuOpen(false);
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

  const handleTabChange = (
    tabId: DashboardTab,
    options?: { preserveCollectionFocus?: boolean }
  ) => {
    if (tabId !== 'collections' || !options?.preserveCollectionFocus) {
      setCollectionFocusAvatarId(null);
    }
    setDashboardTab(tabId);
    setIsMobileMenuOpen(false);
    router.push(dashboardPath(tabId));
  };

  const handleOpenCollectionsFromForge = () => {
    const selectedId = state.selectedAvatarId;
    if (!selectedId) {
      router.push('/dashboard/collections');
      handleTabChange('collections', { preserveCollectionFocus: true });
      return;
    }

    const normalized = normalizeAvatarLineage(state.avatars);
    const avatarById = new Map(normalized.map((avatar) => [avatar.id, avatar]));
    const selected = avatarById.get(selectedId);
    if (!selected) {
      router.push('/dashboard/collections');
      handleTabChange('collections', { preserveCollectionFocus: true });
      return;
    }

    const rootId = resolveCollectionRootId(selected, avatarById);
    const members = getAvatarsInCollection(normalized, rootId);
    const focusAvatarId = selectedId !== rootId ? selectedId : undefined;

    if (members.length > 1) {
      if (focusAvatarId) setCollectionFocusAvatarId(focusAvatarId);
      router.push(getCollectionDetailPath(rootId, { focusAvatarId }));
    } else {
      setCollectionFocusAvatarId(selectedId);
      router.push(getCollectionDetailPath(rootId, { focusAvatarId: selectedId }));
    }
    handleTabChange('collections', { preserveCollectionFocus: true });
  };

  const handleAddVariantsInForge = (baseAvatarId: string) => {
    actions.selectAvatar(baseAvatarId);
    actions.clearQueue();
    setCollectionFocusAvatarId(null);
    setDashboardTab('forge');
    setIsMobileMenuOpen(false);
    router.push('/dashboard/forge');
  };

  const handleOpenCollectionFromOverview = (collectionRootId: string, focusAvatarId?: string) => {
    const path = focusAvatarId
      ? `/dashboard/collections?focus=${encodeURIComponent(focusAvatarId)}`
      : `/dashboard/collections?collection=${encodeURIComponent(collectionRootId)}`;
    if (focusAvatarId) {
      setCollectionFocusAvatarId(focusAvatarId);
    }
    router.push(path);
    handleTabChange('collections', { preserveCollectionFocus: Boolean(focusAvatarId) });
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
          collectionsBadgeCount={collectionStats.variantCollectionCount}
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
                onOpenCollection={handleOpenCollectionFromOverview}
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
                latestAvatar={forgeFocusAvatar}
                onOpenGallery={handleOpenCollectionsFromForge}
                activeBatchId={state.activeBatchId}
                activeBatchParentId={state.activeBatchParentId}
                activeBatchCollectionId={state.activeBatchCollectionId}
                variantQueue={state.queue}
                batchProgress={state.batchProgress}
                libraryAvatars={state.avatars}
                onSelectBaseAvatar={actions.selectAvatar}
                onAddVariantPrompt={actions.addTextToQueue}
                onRemoveVariantPrompt={actions.removeQueueItem}
                onClearVariantQueue={actions.clearQueue}
                onRunVariantBatch={handleRunVariantBatch}
                maxVariantBatchSize={getMaxStyleEditsPerBatch(planConfig.maxBatchSize)}
                creditsPerEdit={creditsPerEdit}
                creditsRemaining={state.creditsRemaining}
                completedVariantBatchParentId={completedVariantBatchParentId}
                onDismissVariantBatchComplete={() => setCompletedVariantBatchParentId(null)}
                onViewVariantCollection={handleViewVariantCollection}
                onBatchImageCompleted={actions.acceptBatchAvatar}
                onBatchTerminal={handleBatchTerminal}
              />
            )}
            {dashboardTab === 'collections' && (
              <CollectionStep
                avatars={state.avatars}
                selectedAvatarId={state.selectedAvatarId}
                focusAvatarId={collectionFocusAvatarId}
                onFocusConsumed={() => setCollectionFocusAvatarId(null)}
                onSelect={handleCollectionSelect}
                onDeleteAll={actions.deleteAll}
                onDeleteAvatar={actions.deleteAvatar}
                onShareToFeed={shareToFeed}
                onPublishCollection={shareCollectionToDiscover}
                onMergeRemoteAvatars={actions.mergeRemoteAvatars}
                onAddVariantsInForge={handleAddVariantsInForge}
                onRefreshLibrary={actions.repairAndSyncLibrary}
              />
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
