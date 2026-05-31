/**
 * [LAYER: INFRASTRUCTURE]
 */
'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { AvatarStudioOrchestrator } from '../src/core/AvatarStudioOrchestrator';
import { SaasOrchestrator } from '../src/core/SaasOrchestrator';
import { CloudflareAdapter } from '../src/infrastructure/CloudflareAdapter';
import { StorageAdapter } from '../src/infrastructure/StorageAdapter';
import { SaasStorageAdapter } from '../src/infrastructure/SaasStorageAdapter';
import { useAvatarStudio } from '../src/ui/hooks/useAvatarStudio';
import { SubscriptionTier } from '../src/domain/models/UserProfile';
import { Avatar } from '../types';

// UI Components
import { IdeationStep } from '../components/steps/IdeationStep';
import { EditorStep } from '../components/steps/EditorStep';
import { CollectionStep } from '../components/steps/CollectionStep';
import { SaaSStep } from '../components/steps/SaaSStep';
import { LandingPage } from '../components/saas/LandingPage';
import { OnboardingFlow } from '../components/saas/OnboardingFlow';
import { OverviewPage } from '../components/saas/OverviewPage';
import { CommunityFeedPage, CommunityPost } from '../components/saas/CommunityFeedPage';
import { DashboardHeader } from '../components/DashboardHeader';
import { DashboardSidebar } from '../components/DashboardSidebar';

import {
  ShieldAlert,
} from 'lucide-react';

const aiService = new CloudflareAdapter();
const storageService = new StorageAdapter();
const saasStorage = new SaasStorageAdapter();
const saasOrchestrator = new SaasOrchestrator(saasStorage);

export type AppRoute = 'landing' | 'onboarding' | 'dashboard';
export type DashboardTab = 'overview' | 'feed' | 'forge' | 'library' | 'sequencer' | 'billing';
export type OnboardingTargetTab = 'overview' | 'forge';

const dashboardPath = (tab: DashboardTab): string =>
  tab === 'overview' ? '/dashboard' : `/dashboard/${tab}`;

const DEFAULT_POSTS: CommunityPost[] = [
  {
    id: 'art-cyber-1',
    creatorName: '@neon_dreamer',
    creatorAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop',
    creatorTier: 'PRO ARTIST',
    title: 'Neon Pilot Avatar',
    collection: 'Original Characters',
    remixesCount: 38,
    imageUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=400&h=520&fit=crop',
    prompt: 'Vivid portrait of a cyberpunk female pilot, neon pink hair, mechanical traits, holographic projections, anime cell-shaded overlay',
    likesCount: 245,
    hasLiked: false,
    comments: [
      { id: 'c1', author: '@paladipixel', text: 'Stunning neon glow work!', timestamp: Date.now() - 3600000 },
      { id: 'c2', author: '@retro_shutter', text: 'Reminds me of 80s Cyberpunk!', timestamp: Date.now() - 1800000 }
    ],
    tags: ['#cyberpunk', '#plasma', '#neon', '#scifi'],
    createdAt: Date.now() - 7200000
  },
  {
    id: 'art-clay-1',
    creatorName: '@clay_sculptor',
    creatorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=150&h=150&fit=crop',
    creatorTier: 'CREATIVE GURU',
    title: 'Vinyl Mechanic Adoptable',
    collection: 'Adoptables',
    remixesCount: 24,
    imageUrl: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?q=80&w=400&h=400&fit=crop',
    prompt: 'Bubbly 3D vinyl toy character, cute stylized mechanic boy with circular goggles and leather details, soft pastel studio lighting',
    likesCount: 189,
    hasLiked: false,
    comments: [],
    tags: ['#clay', '#3dtoy', '#cute', '#vinyl'],
    createdAt: Date.now() - 18000000
  },
  {
    id: 'art-anime-1',
    creatorName: '@retro_shutter',
    creatorAvatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=150&h=150&fit=crop',
    creatorTier: 'GUILD LEADER',
    title: 'Retro Ranger OC',
    collection: 'Original Characters',
    remixesCount: 51,
    imageUrl: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?q=80&w=400&h=580&fit=crop',
    prompt: 'A classic 1980s retro anime manga print illustration, stylish cyberpunk ranger wearing huge glowing visor, high contrast dithered pixel shading',
    likesCount: 312,
    hasLiked: false,
    comments: [
      { id: 'c3', author: '@neon_dreamer', text: 'The dithered pixel shading is perfect.', timestamp: Date.now() - 12000000 }
    ],
    tags: ['#vintageanime', '#manga', '#1980s', '#visor'],
    createdAt: Date.now() - 86400000
  },
  {
    id: 'art-watercolor-1',
    creatorName: '@watercolor_mystic',
    creatorAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=150&h=150&fit=crop',
    creatorTier: 'MASTER COLORIST',
    title: 'Forest Crystal Avatar',
    collection: 'Challenge Builds',
    remixesCount: 19,
    imageUrl: 'https://images.unsplash.com/photo-1518020382113-a7e8fc38eac9?q=80&w=400&h=300&fit=crop',
    prompt: 'Whimsical watercolor illustration, forest elf princess sitting on a magic crystal, soft atmospheric bloom, highly detailed paper texture',
    likesCount: 156,
    hasLiked: false,
    comments: [],
    tags: ['#watercolor', '#elf', '#fantasy', '#fairytale'],
    createdAt: Date.now() - 43200000
  },
  {
    id: 'art-fantasy-1',
    creatorName: '@paladipixel',
    creatorAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=150&h=150&fit=crop',
    creatorTier: 'STYLIST PRO',
    title: 'Golden Paladin Portrait',
    collection: 'Challenge Builds',
    remixesCount: 32,
    imageUrl: 'https://images.unsplash.com/photo-1552053831-71594a27632d?q=80&w=400&h=500&fit=crop',
    prompt: 'Heroic golden paladin clad in glowing white armor, intricate Norse rune engravings, epic cinematic mood, volumetric smoke highlights',
    likesCount: 221,
    hasLiked: false,
    comments: [],
    tags: ['#fantasy', '#armor', '#paladin', '#cinematic'],
    createdAt: Date.now() - 172800000
  }
];

interface AvatarAppProps {
  initialRoute?: AppRoute;
  initialDashboardTab?: DashboardTab;
  initialOnboardingTargetTab?: OnboardingTargetTab;
  initialOnboardingTier?: SubscriptionTier;
}

export function AvatarApp({
  initialRoute = 'landing',
  initialDashboardTab = 'overview',
  initialOnboardingTargetTab = 'overview',
  initialOnboardingTier = 'free',
}: AvatarAppProps) {
  const router = useRouter();
  const { state, selectedAvatar, traits, actions, evolutionState, getTraitsByCategory } =
    useAvatarStudio(aiService, storageService);

  const [route, setRoute] = useState<AppRoute>(initialRoute);
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>(initialDashboardTab);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [posts, setPosts] = useState<CommunityPost[]>(DEFAULT_POSTS);
  const [onboardingTargetTab, setOnboardingTargetTab] =
    useState<OnboardingTargetTab>(initialOnboardingTargetTab);

  const [session, setSession] = useState<{
    workspaceName: string;
    email: string;
    tier: SubscriptionTier;
    stylePreset: string;
    cardDetails?: { number: string; holder: string };
  } | null>(null);

  const saasDisplayState = useMemo(() => ({
    subscription: {
      tier: state.tier,
      planName: state.tier === 'free' ? 'Free Starter' : state.tier === 'creator' ? 'Premium Creator' : 'Pro Studio',
      creditsRemaining: state.creditsRemaining,
      creditsLimit: state.creditsLimit,
      priceMonthly: state.tier === 'free' ? 0 : state.tier === 'creator' ? 19 : 49,
      status: 'active' as const,
      expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
      autoRenew: true,
    },
    transactions: [],
    invoices: [],
    selectedModel: state.selectedModel,
  }), [state.tier, state.creditsRemaining, state.creditsLimit, state.selectedModel]);

  const activeWorkspaceName = session?.workspaceName || 'Demo Creator';
  const activeEmail = session?.email || 'creator@galx.ai';
  const activePlanName = saasDisplayState.subscription.planName;

  const prevAvatarIdRef = useRef<string | null>(null);

  useEffect(() => {
    setRoute(initialRoute);
    setDashboardTab(initialDashboardTab);
    setOnboardingTargetTab(initialOnboardingTargetTab);
    setIsMobileMenuOpen(false);
  }, [initialRoute, initialDashboardTab, initialOnboardingTargetTab]);

  useEffect(() => {
    const hydrate = async () => {
      try {
        const stored =
          localStorage.getItem('galx_workspace_session') ||
          localStorage.getItem('nanobanana_workspace_session');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && parsed.workspaceName) {
            setSession(parsed);
          }
        }
      } catch (e) {
        console.warn('Failed to retrieve workspace session', e);
      }
    };
    hydrate();
  }, []);

  useEffect(() => {
    if (state.selectedAvatarId && state.selectedAvatarId !== prevAvatarIdRef.current) {
      if (dashboardTab === 'forge' || dashboardTab === 'overview') {
        setDashboardTab('library');
        router.push(dashboardPath('library'));
      }
    }
    prevAvatarIdRef.current = state.selectedAvatarId;
  }, [state.selectedAvatarId, dashboardTab, router]);

  const handleStartOnboarding = (selectedTier: SubscriptionTier, targetTab: OnboardingTargetTab = 'overview') => {
    setSession((prev) => (prev ? { ...prev, tier: selectedTier } : null));
    setOnboardingTargetTab(targetTab);
    setRoute('onboarding');
    router.push(`/onboarding?plan=${selectedTier}&target=${targetTab}`);
  };

  const handleOnboardingComplete = (data: {
    workspaceName: string;
    email: string;
    tier: SubscriptionTier;
    stylePreset: string;
    cardDetails?: { number: string; holder: string };
  }) => {
    localStorage.setItem('galx_workspace_session', JSON.stringify(data));
    setSession(data);
    actions.setModel(state.selectedModel);
    setRoute('dashboard');
    setDashboardTab(onboardingTargetTab);
    router.push(dashboardPath(onboardingTargetTab));
  };

  const handleLogout = () => {
    localStorage.removeItem('galx_workspace_session');
    localStorage.removeItem('nanobanana_workspace_session');
    setSession(null);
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

  const handleDemoAccess = () => {
    handleOnboardingComplete({
      workspaceName: 'Demo Creator',
      email: 'creator@galx.ai',
      tier: 'free' as SubscriptionTier,
      stylePreset: 'neon',
    });
  };

  const handleRemixPrompt = (prompt: string) => {
    setDashboardTab('forge');
    router.push(dashboardPath('forge'));
    actions.generate(prompt);
  };

  const handleLikePost = (postId: string) => {
    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        const toggle = !p.hasLiked;
        return {
          ...p,
          hasLiked: toggle,
          likesCount: toggle ? p.likesCount + 1 : p.likesCount - 1
        };
      }
      return p;
    }));
  };

  const handleAddComment = (postId: string, commentText: string) => {
    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        return {
          ...p,
          comments: [
            ...p.comments,
            {
              id: `c-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
              author: `@${activeWorkspaceName.toLowerCase().replace(/\s+/g, '_')}`,
              text: commentText,
              timestamp: Date.now()
            }
          ]
        };
      }
      return p;
    }));
  };

  const handleShareToFeed = (avatar: Avatar) => {
    const isAlreadyShared = posts.some(p => p.imageUrl === avatar.imageData);
    if (isAlreadyShared) {
      alert("This generated avatar is already published to the showroom.");
      return;
    }
    const newPost: CommunityPost = {
      id: `post-shared-${avatar.id}-${Date.now()}`,
      creatorName: `@${activeWorkspaceName.toLowerCase().replace(/\s+/g, '_')}`,
      creatorAvatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?q=80&w=150&h=150&fit=crop',
      creatorTier: activePlanName.toUpperCase(),
      imageUrl: avatar.imageData,
      prompt: avatar.prompt,
      title: 'Generated Avatar Study',
      collection: avatar.category === 'Challenge Builds' ? 'Challenge Builds' : avatar.category === 'Showcase' ? 'Showcase' : 'My Generated Portfolio',
      remixesCount: 0,
      likesCount: 0,
      hasLiked: false,
      comments: [],
      tags: (avatar.category ? [`#${avatar.category.toLowerCase().replace(/\s+/g, '-')}`] : []).concat(['#avatar-maker', '#generated']),
      createdAt: Date.now(),
      isUserPost: true
    };
    setPosts(prev => [newPost, ...prev]);
    setDashboardTab('feed');
    router.push(dashboardPath('feed'));
  };

  const handleTabChange = (tabId: DashboardTab) => {
    setDashboardTab(tabId);
    setIsMobileMenuOpen(false);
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
        onQuickAccess={handleDemoAccess}
        currentCredits={state.creditsRemaining}
        currentTier={saasDisplayState.subscription.planName}
      />
    );
  }

  if (route === 'onboarding') {
    return (
      <OnboardingFlow
        initialTier={session?.tier || initialOnboardingTier}
        onComplete={handleOnboardingComplete}
        onCancel={handleGoHome}
      />
    );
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
              <CollectionStep
                avatars={state.avatars}
                selectedAvatarId={state.selectedAvatarId}
                onSelect={handleCollectionSelect}
                onDeleteAll={actions.deleteAll}
                onDeleteAvatar={actions.deleteAvatar}
                onNavigateToEditor={() => handleTabChange('sequencer')}
                onShareToFeed={handleShareToFeed}
                onUpdateAvatar={actions.updateAvatar}
              />
            )}
            {dashboardTab === 'sequencer' && !selectedAvatar && (
              <div className="text-center py-24 bg-slate-900 border-2 border-dashed border-slate-800 rounded-3xl max-w-lg mx-auto space-y-4">
                <span className="text-4xl block animate-bounce">🎨</span>
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-white">No active character selected</h3>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto leading-normal">
                    The Trait Sequencer overlays custom lighting, lenses, camera grids, and artistic category assets on top of existing creations.
                  </p>
                </div>
                <button
                  onClick={() => handleTabChange('library')}
                  className="bg-slate-950 hover:bg-slate-850 text-[#00e59b] font-mono text-xs font-semibold py-2.5 px-5 rounded-xl border border-slate-850 transition"
                >
                  Select Avatar from Library
                </button>
              </div>
            )}
            {dashboardTab === 'sequencer' && selectedAvatar && (
              <EditorStep
                avatar={selectedAvatar}
                state={{ ...state, saas: saasDisplayState } as any}
                actions={actions as any}
              />
            )}
            {dashboardTab === 'billing' && (
              <SaaSStep
                saas={saasDisplayState}
                avatarsCount={state.avatars.length}
                actions={{
                  selectModel: actions.setModel,
                  changePlan: (tier: SubscriptionTier) => {},
                  topUpCredits: (amount, cost) => {},
                  resetToDefaults: () => {},
                }}
              />
            )}
            {dashboardTab === 'feed' && (
              <CommunityFeedPage
                workspaceName={activeWorkspaceName}
                posts={posts}
                onLikePost={handleLikePost}
                onAddComment={handleAddComment}
                onRemixPrompt={handleRemixPrompt}
                onNavigateTab={handleTabChange}
              />
            )}

          </div>
        </main>
      </div>

      <footer className="py-4 text-center text-[10px] font-mono text-slate-600 border-t border-slate-900 bg-slate-950 flex flex-col sm:flex-row items-center sm:justify-between px-6 gap-2 shrink-0">
        <p>Verified Sandbox Workspace • galx.ai Immersive Creator Showroom</p>
        <p>Your custom style assets are indexed in secure sandbox node ledger</p>
      </footer>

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

export default function HomePage() {
  return <AvatarApp initialRoute="landing" />;
}
