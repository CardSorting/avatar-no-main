import React, { useMemo, useState } from 'react';
import {
  Compass, 
  Layers, 
  Cpu, 
  Zap, 
  Activity,
  ArrowRight,
  Clock,
  Sparkles,
  RefreshCcw,
  BookOpen,
  PlusCircle
} from 'lucide-react';
import { Avatar } from '@/src/domain/models/Avatar';
import { SaasSubscription } from '@/src/domain/models/UserProfile';
import { ManagedImage } from '../ManagedImage';
import { CollectionPreviewCard } from '../CollectionPreviewCard';
import {
  buildCollectionPreviews,
  getCollectionContext,
  normalizeAvatarLineage,
  partitionCollectionPreviews,
  resolveCollectionRootId,
  summarizeLibraryCollections,
} from '../../src/ui/collectionPreviews';

interface OverviewPageProps {
  workspaceName: string;
  email: string;
  subscription: SaasSubscription;
  avatars: Avatar[];
  onNavigateTab: (tab: 'forge' | 'collections' | 'billing') => void;
  onOpenCollection?: (collectionRootId: string, focusAvatarId?: string) => void;
  onQuickGenerate: (prompt: string) => void;
  selectedModel: string;
  onSelectModel: (model: string) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  workspaceName,
  email,
  subscription,
  avatars,
  onNavigateTab,
  onOpenCollection,
  onQuickGenerate,
  selectedModel,
  onSelectModel
}) => {
  const [quickPrompt, setQuickPrompt] = useState('');

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim()) return;
    onQuickGenerate(quickPrompt);
  };

  // Capacity derivations
  const activeLimit = subscription.tier === 'free' ? 10 : (subscription.tier === 'creator' ? 100 : Infinity);
  const capacityPct = activeLimit === Infinity ? 0 : Math.min(100, Math.round((avatars.length / activeLimit) * 100));

  const recentAvatars = avatars.slice(-3).reverse();
  const normalizedAvatars = useMemo(() => normalizeAvatarLineage(avatars), [avatars]);
  const collectionStats = useMemo(
    () => summarizeLibraryCollections(normalizedAvatars),
    [normalizedAvatars]
  );
  const topVariantCollections = useMemo(() => {
    const previews = buildCollectionPreviews(normalizedAvatars);
    return partitionCollectionPreviews(previews).variantCollections.slice(0, 3);
  }, [normalizedAvatars]);

  const avatarById = useMemo(
    () => new Map(normalizedAvatars.map((entry) => [entry.id, entry])),
    [normalizedAvatars]
  );

  return (
    <div className="w-full space-y-6 animate-fade-in pb-12">
      
      {/* 1. Header Banner of Welcome */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[linear-gradient(45deg,#0f172a_0%,#020617_100%)] p-6 sm:p-8">
        {/* Background visual spotlight elements */}
        <div className="absolute top-0 right-0 w-[400px] h-full bg-gradient-to-l from-[#00e59b]/10 to-transparent blur-2xl pointer-events-none" />
        <div className="absolute bottom-[-10px] right-20 text-[100px] leading-none opacity-[0.02] font-extrabold font-mono pointer-events-none select-none">BANANA</div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 relative z-10">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 bg-[#00e59b]/10 border border-[#00e59b]/25 text-[#00e59b] px-3 py-1 rounded-full text-[10px] font-bold tracking-wider font-mono">
              <Sparkles className="w-3 h-3 text-[#00e59b]" /> ACTIVE STUDIO WORKSPACE
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-none">
              Welcome Back, {workspaceName || 'Creative Director'}
            </h2>
            <p className="text-xs text-slate-400">
              Workspace Email: <span className="text-slate-300 font-medium font-mono">{email}</span> • Setup Completed
            </p>
          </div>

          <button 
            onClick={() => onNavigateTab('forge')}
            className="self-start sm:self-auto da-btn-green text-black font-mono text-xs font-bold py-3 px-5 rounded-xl transition flex items-center gap-1.5 shadow-lg shadow-emerald-950/20"
          >
            Launch Creator Studio <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Bento Grid of Quotas and Dials */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Quota 1: Remaining Tokens */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col justify-between relative group hover:border-slate-700 transition-colors">
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold font-sans tracking-widest text-slate-500 uppercase">Image Credits</span>
              <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-[#00e59b]/10 border border-[#00e59b]/25 text-[#00e59b] uppercase">
                {subscription.planName.split(' ')[0]}
              </span>
            </div>
            
            <div>
              <div className="flex items-baseline gap-1.5">
                <strong className="text-3xl font-bold font-mono text-white">⚡ {subscription.creditsRemaining}</strong>
                <span className="text-xs text-slate-500">remaining / {subscription.creditsLimit} total</span>
              </div>
              <p className="text-[10.5px] text-slate-400 mt-2 leading-relaxed">
                Your credits are spent when generating characters or editing traits. Switch models or buy top-ups anytime.
              </p>
            </div>
          </div>
          
          <div className="pt-6 border-t border-slate-800/80 mt-4">
            <button 
              onClick={() => onNavigateTab('billing')}
              className="text-xs font-bold font-mono text-[#00e59b] hover:text-[#05cc47] transition-colors flex items-center gap-1"
            >
              Configure Subscription Credits <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Quota 2: Library capacity capacity */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col justify-between hover:border-slate-700 transition-colors">
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold font-sans tracking-widest text-slate-500 uppercase">Avatar Gallery Space</span>
              <span className="text-[10px] font-bold font-mono text-slate-400">
                {avatars.length} Assets
              </span>
            </div>

            <div>
              <div className="flex items-baseline gap-1.5">
                <strong className="text-3xl font-bold font-mono text-white">{avatars.length} / {activeLimit === Infinity ? '∞' : activeLimit}</strong>
                <span className="text-xs text-slate-500">slots</span>
              </div>
              
              {/* Progress bar */}
              <div className="w-full bg-slate-950 border border-slate-800 h-2 rounded-full overflow-hidden mt-3">
                <div 
                  className={`h-full rounded-full transition-all duration-500
                    ${capacityPct > 80 ? 'bg-amber-500' : 'bg-[#00e59b]'}`}
                  style={{ width: `${activeLimit === Infinity ? 10 : capacityPct}%` }}
                />
              </div>

              <p className="text-[10.5px] text-slate-400 mt-2 leading-relaxed">
                {activeLimit === Infinity 
                  ? 'Unlimited slots enabled. Forge and variations run unconstrained.' 
                  : `Your ${subscription.planName} allows storing up to ${activeLimit} custom avatars in your secure local library.`}
              </p>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-800/80 mt-4">
            <button 
              onClick={() => onNavigateTab('collections')}
              className="text-xs font-bold font-mono text-[#00e59b] hover:text-[#05cc47] transition-colors flex items-center gap-1"
            >
              Open Collections <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Quota 3: Rendering model selection node */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col justify-between hover:border-slate-700 transition-colors">
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold font-sans tracking-widest text-slate-500 uppercase">AI Rendering Quality Mode</span>
              <span className="text-[10px] font-bold font-mono text-emerald-450 text-emerald-400 flex items-center gap-1">
                <Activity className="w-3 h-3 animate-pulse" /> AI Engine Active
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <strong className="text-base font-bold text-white block truncate">{selectedModel}</strong>
                <span className="text-[10px] font-mono text-slate-400 block uppercase mt-0.5">
                  {selectedModel === 'google/nano-banana-2-hd' ? '💎 High-Detail HD Quality (20 credits)' : 'Standard High-Speed Quality (10 credits)'}
                </span>
              </div>

              {/* Fast switch button */}
              <div className="flex items-center gap-1.5 p-1 bg-slate-950 rounded-lg border border-slate-800">
                <button 
                  onClick={() => onSelectModel('google/nano-banana-2')}
                  className={`w-1/2 text-[10px] font-mono font-bold py-1 px-2 rounded uppercase text-center transition
                    ${selectedModel === 'google/nano-banana-2' 
                      ? 'bg-[#00e59b] text-black shadow' 
                      : 'text-slate-400 hover:text-slate-300'}`}
                >
                  Standard
                </button>
                <button 
                  onClick={() => onSelectModel('google/nano-banana-2-hd')}
                  disabled={subscription.tier === 'free'}
                  className={`w-1/2 text-[10px] font-mono font-bold py-1 px-2 rounded uppercase text-center transition flex justify-center items-center gap-0.5
                    ${selectedModel === 'google/nano-banana-2-hd' 
                      ? 'bg-[#00e59b] text-black shadow' 
                      : 'text-slate-400 hover:text-slate-300'}`}
                >
                  <span>HD 💎</span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800/80 mt-2 flex justify-between items-center">
            {subscription.tier === 'free' ? (
              <span className="text-[10px] font-mono text-slate-500">HD requires upgrade</span>
            ) : (
              <span className="text-[10px] font-mono text-slate-500">Selected engine verified</span>
            )}
          </div>
        </div>

      </div>

      {/* 3. Horizontal Grid: Quick Prompt Console and Recent Items */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        
        {/* Left Col: Quick Prompt Generator console */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <span className="text-lg">⚡</span>
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Quick Generator</h3>
              <p className="text-[10.5px] text-[#00e59b] block font-sans">CREATE A NEW AVATAR INSTANTLY</p>
            </div>
          </div>

          <form onSubmit={handleQuickSubmit} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <label className="text-[10px] font-sans font-bold text-slate-500 uppercase block">Describe Your Avatar Vision</label>
              <textarea 
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder="A futuristic cyber detective standing in rain, neon billboard background, dithered 3d render..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs text-slate-300 placeholder-slate-700 outline-none focus:ring-1 focus:ring-[#00e59b] h-28 resize-none font-semibold leading-normal"
              />
            </div>

            <button 
              type="submit"
              disabled={!quickPrompt.trim()}
              className="w-full da-btn-green hover:bg-emerald-450 disabled:opacity-40 disabled:cursor-not-allowed text-black font-sans text-xs font-bold py-3 uppercase tracking-wider rounded-xl transition flex items-center justify-center gap-2"
            >
              <PlusCircle className="w-4 h-4" /> Start Quick Render
            </button>
          </form>

          <p className="text-[10px] text-slate-500 font-sans text-center">
            Instantly creates a new custom character in your gallery.
          </p>
        </div>

        {/* Right Col: Recent Assets view */}
        <div className="lg:col-span-3 bg-slate-900 border border-slate-800 p-6 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800/80 pb-3">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-slate-400" /> Recent Creations In Library
              </h3>
              <button 
                onClick={() => onNavigateTab('collections')}
                className="text-xs font-sans text-[#00e59b] hover:text-emerald-300 transition underline"
              >
                View Gallery
              </button>
            </div>

            {/* Check if images exist */}
            {recentAvatars.length === 0 ? (
              <div className="py-12 text-center rounded-xl border border-dashed border-slate-800/80 flex flex-col items-center justify-center space-y-2">
                <span className="text-3xl block">📁</span>
                <strong className="text-xs text-slate-300 font-bold block">No creations logged yet</strong>
                <p className="text-[10px] text-slate-400 max-w-xs leading-relaxed">
                  Your sandbox is set up successfully. Launch your studio prompt or run quick forge triggers above to populate assets.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-4">
                {recentAvatars.map((avatar) => {
                  const rootId = resolveCollectionRootId(avatar, avatarById);
                  const collectionContext = getCollectionContext(avatar, normalizedAvatars);
                  const inTree = collectionContext.memberCount > 1;

                  return (
                  <div 
                    key={avatar.id}
                    onClick={() => {
                      if (onOpenCollection) {
                        onOpenCollection(rootId, avatar.id);
                        return;
                      }
                      onNavigateTab('collections');
                    }}
                    className="group rounded-xl overflow-hidden border border-slate-800/60 cursor-pointer relative aspect-square bg-slate-950 transition-all hover:scale-103 hover:border-slate-700"
                  >
                    {inTree && (
                      <span className="absolute top-1.5 left-1.5 z-10 text-[7px] font-mono font-bold uppercase tracking-wider bg-slate-950/90 text-[#00e59b] border border-[#00e59b]/25 px-1 rounded">
                        {avatar.parentId ? 'Variant' : 'Base'}
                      </span>
                    )}
                    <ManagedImage
                      src={avatar.imageData} 
                      alt={avatar.prompt} 
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      referrerPolicy="no-referrer"
                      rootMargin="320px"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/0 to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-2 flex items-end">
                      <p className="text-[8px] font-mono text-slate-200 truncate w-full">{avatar.prompt}</p>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-800/80 text-[10px] font-mono text-slate-500 flex justify-between items-center mt-2">
            <span>DATABASE: INDEXEDDB_REST</span>
            <span className="flex items-center gap-1 text-[10px] text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-450 bg-emerald-400 animate-ping" /> Connection Stable
            </span>
          </div>

        </div>

      </div>

      {topVariantCollections.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#00e59b]" />
                Variant collections
              </h3>
              <p className="text-[10.5px] text-slate-500 mt-1">
                {collectionStats.variantCollectionCount} parent-anchored group
                {collectionStats.variantCollectionCount === 1 ? '' : 's'} ·{' '}
                {collectionStats.linkedVariantCount} linked variant
                {collectionStats.linkedVariantCount === 1 ? '' : 's'} ·{' '}
                {collectionStats.standaloneCount} standalone
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('collections')}
              className="text-xs font-mono text-[#00e59b] hover:text-emerald-300 transition underline"
            >
              View all collections
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {topVariantCollections.map((preview) => (
              <CollectionPreviewCard
                key={preview.id}
                preview={preview}
                onOpen={(rootId) => {
                  if (onOpenCollection) {
                    onOpenCollection(rootId);
                  } else {
                    onNavigateTab('collections');
                  }
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Footer / Info Banner */}
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex gap-4 items-start text-left">
          <div className="w-10 h-10 bg-[#00e59b]/10 border border-[#00e59b]/25 text-[#00e59b] rounded-lg flex items-center justify-center shrink-0 mt-0.5">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white uppercase tracking-wide">Immersive Character Creation Portal</h4>
            <p className="text-xs text-slate-400 leading-relaxed mt-1 max-w-xl">
              Use custom style tags, lighting, dynamic preset cues, and visual traits to forge unique, high-fidelity avatar concepts.
            </p>
          </div>
        </div>
      </div>

    </div>
  );
};
