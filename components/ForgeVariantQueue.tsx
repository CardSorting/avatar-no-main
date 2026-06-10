'use client';

import React, { useCallback, useState } from 'react';
import { Layers, Play, Trash2 } from 'lucide-react';
import { Avatar } from '@/src/domain/models/Avatar';
import { QueueItem } from '../src/domain/models/Trait';
import { Button } from './Button';
import {
  estimateVariantBatchCredits,
  getCollectionContext,
} from '../src/ui/collectionPreviews';

interface ForgeVariantQueueProps {
  baseAvatar: Avatar;
  libraryAvatars: Avatar[];
  queue: QueueItem[];
  isBatching: boolean;
  batchProgress: { current: number; total: number } | null;
  maxVariants?: number;
  creditsPerEdit?: number;
  creditsRemaining?: number;
  onAddPrompt: (text: string) => void;
  onRemoveItem: (id: string) => void;
  onClearQueue: () => void;
  onRunBatch: () => void;
}

export const ForgeVariantQueue: React.FC<ForgeVariantQueueProps> = ({
  baseAvatar,
  libraryAvatars,
  queue,
  isBatching,
  batchProgress,
  maxVariants = 2,
  creditsPerEdit = 2,
  creditsRemaining,
  onAddPrompt,
  onRemoveItem,
  onClearQueue,
  onRunBatch,
}) => {
  const [prompt, setPrompt] = useState('');
  const collectionContext = getCollectionContext(baseAvatar, libraryAvatars);
  const atVariantCap = queue.length >= maxVariants;
  const estimatedCredits = estimateVariantBatchCredits(queue.length, creditsPerEdit);
  const insufficientCredits =
    creditsRemaining !== undefined && estimatedCredits > creditsRemaining;

  const isDuplicatePrompt = useCallback(
    (text: string) => {
      const key = text.trim().toLowerCase();
      return queue.some((item) => item.prompt.trim().toLowerCase() === key);
    },
    [queue]
  );

  const handleAdd = useCallback(() => {
    const trimmed = prompt.trim();
    if (!trimmed || atVariantCap || isDuplicatePrompt(trimmed)) return;
    onAddPrompt(trimmed);
    setPrompt('');
  }, [atVariantCap, isDuplicatePrompt, onAddPrompt, prompt]);

  const VARIANT_PROMPT_CHIPS = [
    'neon cyberpunk rim lighting',
    'soft pastel clay material',
    '8-bit pixel dithered palette',
    'cinematic volumetric fog',
  ];

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/55 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-[#00e59b] flex items-center gap-1">
            <Layers className="w-3 h-3" />
            Build style variants
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Queue style edits on this base — the batch API links variants under one collection tree.
          </p>
          {collectionContext.memberCount > 1 && (
            <p className="text-[10px] text-slate-500 font-mono mt-1">
              {collectionContext.memberCount} in tree · {collectionContext.variantCount} variant
              {collectionContext.variantCount === 1 ? '' : 's'}
            </p>
          )}
        </div>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              handleAdd();
            }
          }}
          placeholder="e.g. neon rim light, clay texture, 8-bit palette"
          disabled={isBatching || atVariantCap}
          className="flex-1 h-9 rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-200 placeholder:text-slate-600 outline-none focus:border-[#00e59b] focus:ring-2 focus:ring-[#00e59b]/20 disabled:opacity-50"
        />
        <Button
          type="button"
          variant="secondary"
          onClick={handleAdd}
          disabled={
            isBatching || !prompt.trim() || atVariantCap || isDuplicatePrompt(prompt)
          }
          className="text-xs px-3 shrink-0"
        >
          Add
        </Button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {VARIANT_PROMPT_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={isBatching || atVariantCap}
            onClick={() => {
              if (!isDuplicatePrompt(chip)) onAddPrompt(chip);
            }}
            className="text-[10px] px-2 py-1 rounded-md border border-slate-800 text-slate-400 hover:text-[#00e59b] hover:border-[#00e59b]/30 disabled:opacity-40"
          >
            + {chip}
          </button>
        ))}
      </div>

      <p className="text-[10px] text-slate-500 font-mono">
        {queue.length}/{maxVariants} style edits (tier max) · ~{estimatedCredits} credits
        {creditsRemaining !== undefined ? ` · balance ${creditsRemaining}` : ''}
      </p>
      {insufficientCredits && (
        <p className="text-[10px] text-amber-400/90">
          Need {estimatedCredits} credits for this batch — top up or remove queued prompts.
        </p>
      )}

      {queue.length > 0 && (
        <ul className="max-h-32 overflow-y-auto space-y-1.5 custom-scrollbar">
          {queue.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5"
            >
              <span className="text-[11px] text-slate-300 line-clamp-2 flex-1">{item.prompt}</span>
              <button
                type="button"
                onClick={() => onRemoveItem(item.id)}
                disabled={isBatching}
                className="text-slate-500 hover:text-red-400 disabled:opacity-40"
                aria-label="Remove queued prompt"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          type="button"
          variant="primary"
          onClick={onRunBatch}
          disabled={isBatching || queue.length === 0 || insufficientCredits}
          isLoading={isBatching}
          className="text-xs px-4 flex items-center gap-1.5"
        >
          <Play className="w-3.5 h-3.5" />
          Run {queue.length} variant{queue.length === 1 ? '' : 's'}
        </Button>
        {queue.length > 0 && (
          <button
            type="button"
            onClick={onClearQueue}
            disabled={isBatching}
            className="text-[11px] text-slate-500 hover:text-slate-300 disabled:opacity-40"
          >
            Clear queue
          </button>
        )}
        {isBatching && batchProgress && (
          <span className="text-[10px] font-mono text-[#00e59b]">
            {batchProgress.current}/{batchProgress.total}
          </span>
        )}
      </div>
    </div>
  );
};
