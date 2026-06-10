
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../Button';
import { Modal } from '../Modal';
import { DEFAULT_AVATAR_PROMPT } from '../../constants';
import { Avatar } from '@/src/domain/models/Avatar';
import { ManagedImage } from '../ManagedImage';
import { BatchProgress } from '../realtime/BatchProgress';
import type { BatchImage } from '../../src/ui/hooks/useBatchProgress';
import type { BatchState } from '../../src/infrastructure/batchApi';
import type { QueueItem } from '../../src/domain/models/Trait';
import { ForgeVariantQueue } from '../ForgeVariantQueue';
import { ForgeBasePicker } from '../ForgeBasePicker';
import { getCollectionContext } from '../../src/ui/collectionPreviews';

interface IdeationStepProps {
  onGenerate: (prompt: string, referenceImage?: string) => void;
  onBatchGenerate: (items: { prompt: string; referenceImage?: string }[]) => void;
  isGenerating: boolean;
  latestAvatar?: Avatar;
  onOpenGallery?: () => void;
  activeBatchId?: string | null;
  activeBatchParentId?: string | null;
  activeBatchCollectionId?: string | null;
  variantQueue?: QueueItem[];
  batchProgress?: { current: number; total: number } | null;
  libraryAvatars?: Avatar[];
  onSelectBaseAvatar?: (id: string) => void;
  onAddVariantPrompt?: (text: string) => void;
  onRemoveVariantPrompt?: (id: string) => void;
  onClearVariantQueue?: () => void;
  onRunVariantBatch?: () => void;
  maxVariantBatchSize?: number;
  creditsPerEdit?: number;
  creditsRemaining?: number;
  completedVariantBatchParentId?: string | null;
  onDismissVariantBatchComplete?: () => void;
  onViewVariantCollection?: (parentId: string) => void;
  onBatchImageCompleted?: (image: BatchImage) => void;
  onBatchTerminal?: (batch: BatchState) => void;
}

const JSON_TEMPLATE = `[
  {
    "prompt": "A cyberpunk street vendor selling neon noodles, cinematic lighting"
  },
  {
    "prompt": "A portrait of a robot gardener in a greenhouse, detailed 8k"
  },
  {
    "prompt": "An astronaut floating in a nebula, digital art style, synthwave colors"
  }
]`;

const MAX_BULK_JSON_CHARS = 60000;
const MAX_BULK_PROMPTS = 30;
const MAX_PROMPT_CHARS = 4000;

export const IdeationStep: React.FC<IdeationStepProps> = ({
  onGenerate,
  onBatchGenerate,
  isGenerating,
  latestAvatar,
  onOpenGallery,
  activeBatchId,
  activeBatchParentId,
  activeBatchCollectionId,
  variantQueue = [],
  batchProgress = null,
  libraryAvatars = [],
  onSelectBaseAvatar,
  onAddVariantPrompt,
  onRemoveVariantPrompt,
  onClearVariantQueue,
  onRunVariantBatch,
  maxVariantBatchSize = 2,
  creditsPerEdit = 2,
  creditsRemaining,
  completedVariantBatchParentId,
  onDismissVariantBatchComplete,
  onViewVariantCollection,
  onBatchImageCompleted,
  onBatchTerminal,
}) => {
  const [prompt, setPrompt] = useState(DEFAULT_AVATAR_PROMPT);

  const forgeCollectionContext = useMemo(() => {
    if (!latestAvatar) return null;
    return getCollectionContext(latestAvatar, libraryAvatars);
  }, [latestAvatar, libraryAvatars]);

  useEffect(() => {
    if (latestAvatar?.id && onSelectBaseAvatar) {
      onSelectBaseAvatar(latestAvatar.id);
    }
  }, [latestAvatar?.id, onSelectBaseAvatar]);

  useEffect(() => {
    const seed = localStorage.getItem('galx_remix_seed_prompt');
    if (seed) {
      localStorage.removeItem('galx_remix_seed_prompt');
      setPrompt(seed);
    }
  }, []);

  // Prompt helper function for non-technical users
  const handleKeywordSelect = (keyword: string) => {
    setPrompt(prev => {
      const trimmed = prev.trim();
      if (!trimmed) return keyword;
      if (trimmed.endsWith('.')) return `${trimmed} ${keyword}`;
      if (trimmed.endsWith(',')) return `${trimmed} ${keyword}`;
      return `${trimmed}, ${keyword}`;
    });
  };

  const starterKeywords = [
    { label: '3D Toy Style', keyword: 'cute 3D plastic toy style, bubbly chibi features' },
    { label: 'Cute Anime', keyword: 'vintage cell-shaded anime vector style' },
    { label: 'Retro 8-Bit', keyword: 'retro 8-bit pixel art style, dithered arcade colors' },
    { label: 'Neon Cyber', keyword: 'futuristic cyberpunk outfit, high-contrast neon accents' },
    { label: 'Cinematic Glow', keyword: 'dramatic volumetric rim lighting, crisp textures' },
    { label: 'Pastel Minimal', keyword: 'aesthetic minimalist soft pastel clay textures' },
  ];

  const starterBriefs = [
    'Original character portrait, expressive face, memorable silhouette, portfolio-ready avatar composition',
    'Adoptable character icon, clear visual theme, charming accessories, high-readability profile image',
    'Fantasy guild avatar, ornate costume details, dramatic lighting, strong emblem-inspired color palette',
  ];

  // Modal State
  const [isJsonModalOpen, setIsJsonModalOpen] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [copyButtonText, setCopyButtonText] = useState('Copy Template');
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyTemplate = () => {
    navigator.clipboard.writeText(JSON_TEMPLATE);
    setCopyButtonText("Copied! ✓");
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopyButtonText("Copy Template");
      copyTimerRef.current = null;
    }, 2000);
    if (!jsonInput.trim()) {
        setJsonInput(JSON_TEMPLATE);
    }
  };

  const handleBatchSubmit = () => {
    setJsonError(null);
    try {
        if (jsonInput.length > MAX_BULK_JSON_CHARS) {
            throw new Error(`Bulk JSON is too large. Keep it under ${MAX_BULK_JSON_CHARS.toLocaleString()} characters.`);
        }

        const parsed = JSON.parse(jsonInput);
        if (!Array.isArray(parsed)) {
            throw new Error("Input must be a JSON array (start with [ and end with ])");
        }
        
        const validItems = parsed
            .filter(item => item && typeof item.prompt === 'string' && item.prompt.trim().length > 0)
            .map(item => ({
                prompt: item.prompt.trim().slice(0, MAX_PROMPT_CHARS),
            }));
        
        if (validItems.length === 0) {
            throw new Error("No valid items found. Each item must have a 'prompt' string property.");
        }

        if (validItems.length > MAX_BULK_PROMPTS) {
            throw new Error(`Bulk creator supports up to ${MAX_BULK_PROMPTS} prompts at a time.`);
        }

        onBatchGenerate(validItems);
        setIsJsonModalOpen(false);
        setJsonInput('');
    } catch (err: any) {
        setJsonError(err.message || "Invalid JSON format");
    }
  };

  return (
    <div className="max-w-4xl mx-auto w-full animate-fade-in">
      <div className="bg-slate-800/40 rounded-2xl p-8 border border-slate-700/50 shadow-xl backdrop-blur-sm relative">
        
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#00e59b] to-[#05cc47] mx-auto flex items-center justify-center shadow-lg shadow-[#00e59b]/20 mb-4 text-3xl">
            💡
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">Create Your Concept</h2>
          <p className="text-slate-400">Describe a character and generate avatar artwork inside the maker.</p>
        </div>

        {/* Batch Toggle Button */}
        <div className="absolute top-8 right-8 hidden md:block">
            <button 
                onClick={() => setIsJsonModalOpen(true)}
                disabled={isGenerating}
                className="text-xs font-semibold text-[#00e59b] hover:text-[#05cc47] flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#00e59b]/30 hover:bg-[#00e59b]/10 transition-colors disabled:opacity-50"
            >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" /></svg>
                Bulk Prompt Creator
            </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6">
          
          {/* Left: Input Controls */}
          <div className="space-y-6">
            
            {/* Prompt Area */}
            <div className="space-y-3">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400 ml-1">Describe Your Avatar Vision</label>
              <div className="relative group">
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value.slice(0, MAX_PROMPT_CHARS))}
                  disabled={isGenerating}
                  placeholder="E.g., A cyberpunk samurai with neon armor..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-5 text-base focus:ring-2 focus:ring-[#00e59b] focus:border-transparent outline-none resize-none h-40 text-slate-200 placeholder-slate-600 transition-all shadow-inner disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <div className="absolute bottom-4 right-4 text-xs font-mono text-slate-500 pointer-events-none bg-slate-800/80 px-2 py-1 rounded">
                  {prompt.length} chars
                </div>
              </div>

              {/* Spark Imagination Prompt Starters */}
              <div className="space-y-2 bg-slate-950/60 p-3.5 rounded-xl border border-slate-850">
                <span className="text-[10px] font-mono font-bold text-slate-450 uppercase tracking-widest block">
                  Avatar Style Tags
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {starterKeywords.map((item, i) => (
                    <button
                      key={i}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => handleKeywordSelect(item.keyword)}
                      className="text-[11px] font-medium px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-850 hover:border-[#00e59b] border border-slate-800 text-slate-350 hover:text-white transition-all transform hover:-translate-y-0.5 active:translate-y-0"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2 bg-slate-950/60 p-3.5 rounded-xl border border-slate-850">
              <span className="text-[10px] font-mono font-bold text-slate-450 uppercase tracking-widest block">
                Maker Briefs
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {starterBriefs.map((brief) => (
                  <button
                    key={brief}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setPrompt(brief)}
                    className="text-left text-[11px] leading-normal p-3 rounded-xl bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-[#00e59b] text-slate-300 hover:text-white transition-all"
                  >
                    {brief}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-slate-950/60 border border-slate-850 rounded-xl p-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#00e59b]/10 border border-[#00e59b]/25 flex items-center justify-center shrink-0">
                  <span className="text-[#00e59b] font-mono text-xs font-bold">AI</span>
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">Avatar-Maker Only</h3>
                  <p className="text-xs text-slate-400 leading-relaxed mt-1">
                    This studio creates new avatars from prompts and brief presets. Finished work lands in My Style Portfolio for editing, organizing, and publishing.
                  </p>
                </div>
              </div>
            </div>

            {/* Action Button */}
            <div className="flex flex-col gap-3">
                <Button 
                  onClick={() => onGenerate(prompt)} 
                  disabled={isGenerating || !prompt.trim()} 
                  isLoading={isGenerating}
                  className="w-full py-4 text-lg shadow-xl shadow-emerald-950/20 mt-2 da-btn-green text-black hover:bg-emerald-450 border-none"
                >
                  {isGenerating ? 'Forging Character...' : 'Generate Concept'}
                </Button>
                
                {/* Mobile only batch button */}
                <button 
                    onClick={() => setIsJsonModalOpen(true)}
                    disabled={isGenerating}
                    className="md:hidden w-full text-center text-xs text-[#00e59b] py-2 border border-[#00e59b]/30 rounded-lg hover:bg-[#00e59b]/10 disabled:opacity-50"
                >
                    Or use Bulk Prompt Creator
              </button>
            </div>
          </div>

          <aside className="rounded-2xl border border-slate-800 bg-slate-950/55 p-4 flex flex-col gap-4 min-h-[320px]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">Latest Result</h3>
                <p className="text-[11px] text-slate-500 mt-1">New images appear here first.</p>
              </div>
              {latestAvatar && onOpenGallery && (
                <button
                  type="button"
                  onClick={onOpenGallery}
                  className="text-[11px] font-semibold text-[#00e59b] hover:text-emerald-300 underline"
                >
                  Open Collections
                </button>
              )}
            </div>

            <div className="relative aspect-square overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
              {latestAvatar ? (
                <ManagedImage
                  src={latestAvatar.imageData}
                  alt={latestAvatar.prompt}
                  loading="eager"
                  unloadWhenHidden={false}
                  className="h-full w-full object-contain"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center p-6 text-center">
                  <div>
                    <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-[#00e59b]">
                      AI
                    </div>
                    <p className="text-xs font-semibold text-slate-300">No generated image yet</p>
                    <p className="text-[11px] text-slate-500 mt-1">Run a prompt to preview the newest result without leaving Forge.</p>
                  </div>
                </div>
              )}

              {isGenerating && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
                  <div className="rounded-xl border border-[#00e59b]/30 bg-slate-950/90 px-4 py-3 text-center shadow-xl">
                    <svg className="mx-auto mb-2 h-6 w-6 animate-spin text-[#00e59b]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#00e59b]">Generating</span>
                  </div>
                </div>
              )}
            </div>

            {latestAvatar && (
              <p className="line-clamp-3 text-xs leading-relaxed text-slate-400">{latestAvatar.prompt}</p>
            )}
          </aside>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs text-slate-500 mt-6">
          <span>Powered by</span>
          <span className="font-mono text-[#00e59b]">OpenRouter (google/gemini-2.5-flash-image)</span>
        </div>
      </div>

      {latestAvatar && onRunVariantBatch && onAddVariantPrompt && (
        <div className="mt-6 space-y-3">
          {forgeCollectionContext && forgeCollectionContext.memberCount > 1 && onOpenGallery && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400">
                Selected base is in a {forgeCollectionContext.memberCount}-avatar collection (
                {forgeCollectionContext.variantCount} variant
                {forgeCollectionContext.variantCount === 1 ? '' : 's'}).
              </p>
              <button
                type="button"
                onClick={onOpenGallery}
                className="text-[11px] font-semibold text-[#00e59b] hover:text-emerald-300 underline shrink-0"
              >
                Open collection
              </button>
            </div>
          )}
          {onSelectBaseAvatar && libraryAvatars.length > 1 && (
            <ForgeBasePicker
              avatars={libraryAvatars}
              selectedId={latestAvatar.id}
              onSelect={onSelectBaseAvatar}
              disabled={isGenerating}
            />
          )}
          <ForgeVariantQueue
            baseAvatar={latestAvatar}
            libraryAvatars={libraryAvatars}
            queue={variantQueue}
            isBatching={isGenerating}
            batchProgress={batchProgress}
            onAddPrompt={onAddVariantPrompt}
            onRemoveItem={onRemoveVariantPrompt ?? (() => {})}
            onClearQueue={onClearVariantQueue ?? (() => {})}
            onRunBatch={onRunVariantBatch}
            maxVariants={maxVariantBatchSize}
            creditsPerEdit={creditsPerEdit}
            creditsRemaining={creditsRemaining}
          />
        </div>
      )}

      {completedVariantBatchParentId && !activeBatchId && onViewVariantCollection && (
        <div className="mt-6 rounded-xl border border-[#00e59b]/25 bg-[#00e59b]/5 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-300">
            Variant batch finished — new style edits were linked to your collection.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onViewVariantCollection(completedVariantBatchParentId)}
              className="text-[11px] font-semibold text-[#00e59b] hover:text-emerald-300 underline"
            >
              View collection
            </button>
            {onDismissVariantBatchComplete && (
              <button
                type="button"
                onClick={onDismissVariantBatchComplete}
                className="text-[11px] text-slate-500 hover:text-slate-300"
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      )}

      {activeBatchId && (
        <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/45 p-4 space-y-3">
          {activeBatchParentId && (
            <div className="rounded-xl border border-[#00e59b]/20 bg-[#00e59b]/5 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#00e59b]">
                  Style variant batch
                </p>
                <p className="text-xs text-slate-300 mt-0.5">
                  New images link to your selected base avatar as collection variants.
                </p>
                {activeBatchCollectionId && (
                  <p className="text-[10px] text-slate-500 font-mono mt-1 truncate max-w-md">
                    Collection · {activeBatchCollectionId}
                  </p>
                )}
              </div>
              {onOpenGallery && (
                <button
                  type="button"
                  onClick={onOpenGallery}
                  className="text-[11px] font-semibold text-[#00e59b] hover:text-emerald-300 underline shrink-0"
                >
                  View collection
                </button>
              )}
            </div>
          )}
          <BatchProgress
            batchId={activeBatchId}
            lineageDefaults={
              activeBatchParentId
                ? {
                    parentJobId: activeBatchParentId,
                    collectionId: activeBatchCollectionId ?? null,
                  }
                : undefined
            }
            onImageCompleted={onBatchImageCompleted}
            onTerminal={onBatchTerminal}
          />
        </div>
      )}

      {/* Bulk Prompter Modal */}
      <Modal isOpen={isJsonModalOpen} onClose={() => setIsJsonModalOpen(false)} title="Bulk Prompt Creator Hub">
         <div className="p-6 space-y-4">
            <p className="text-sm text-slate-300">
                Generate multiple custom characters at once. Add up to {MAX_BULK_PROMPTS} prompts; each prompt is capped at {MAX_PROMPT_CHARS.toLocaleString()} characters.
            </p>

            <div className="relative">
                <textarea
                    value={jsonInput}
                    onChange={(e) => setJsonInput(e.target.value.slice(0, MAX_BULK_JSON_CHARS))}
                    placeholder={JSON_TEMPLATE}
                    className="w-full h-64 bg-slate-950 border border-slate-700 rounded-lg p-4 font-mono text-xs text-slate-300 focus:ring-2 focus:ring-[#00e59b] outline-none resize-none custom-scrollbar"
                />
                 <button 
                    onClick={handleCopyTemplate}
                    className="absolute top-2 right-2 text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 px-2 py-1 rounded border border-slate-600 transition-colors"
                >
                    {copyButtonText}
                </button>
                <div className="absolute bottom-2 right-2 text-[10px] font-mono text-slate-500 bg-slate-900/90 px-2 py-1 rounded border border-slate-800">
                    {jsonInput.length.toLocaleString()} / {MAX_BULK_JSON_CHARS.toLocaleString()}
                </div>
            </div>

            {jsonError && (
                <div className="p-3 bg-red-900/30 border border-red-500/30 rounded-lg text-red-200 text-xs flex items-center gap-2">
                    <span>!</span> {jsonError}
                </div>
            )}

            <div className="flex gap-3 justify-end pt-2">
                <Button variant="secondary" onClick={() => setIsJsonModalOpen(false)}>
                    Cancel
                </Button>
                <Button variant="primary" onClick={handleBatchSubmit} disabled={!jsonInput.trim()}>
                    Process Batch
                </Button>
            </div>
         </div>
      </Modal>
    </div>
  );
};
