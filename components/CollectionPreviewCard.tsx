import React, { useMemo } from 'react';
import { ArrowRight, Compass, FolderOpen, Layers } from 'lucide-react';
import { ManagedImage } from './ManagedImage';
import type { CollectionPreview } from '../src/ui/collectionPreviews';

interface CollectionPreviewCardProps {
  preview: CollectionPreview;
  onOpen: (collectionId: string) => void;
  isOnDiscover?: boolean;
}

const formatRelativeTime = (timestamp: number | null): string => {
  if (!timestamp) return 'No items yet';
  const diff = Date.now() - timestamp;
  const hours = Math.floor(diff / (1000 * 60 * 60));
  if (hours < 1) return 'Updated just now';
  if (hours < 24) return `Updated ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Updated yesterday';
  return `Updated ${days}d ago`;
};

const PreviewMosaic: React.FC<{ preview: CollectionPreview }> = ({ preview }) => {
  const tiles = useMemo(() => {
    const ordered = preview.rootAvatar
      ? [
          preview.rootAvatar,
          ...preview.avatars.filter((avatar) => avatar.id !== preview.rootAvatar?.id),
        ]
      : preview.avatars;
    return ordered.slice(0, 4);
  }, [preview.avatars, preview.rootAvatar]);

  if (tiles.length === 0) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/80">
        <FolderOpen className="w-8 h-8 text-slate-600" />
        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Empty</span>
      </div>
    );
  }

  if (tiles.length === 1) {
    return (
      <ManagedImage
        src={tiles[0].imageData}
        alt={tiles[0].prompt}
        className="absolute inset-0 w-full h-full object-cover"
      />
    );
  }

  return (
    <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-0.5 bg-slate-950">
      {tiles.map((avatar, index) => (
        <div key={avatar.id} className="relative overflow-hidden bg-slate-900">
          <ManagedImage
            src={avatar.imageData}
            alt={avatar.prompt}
            className="w-full h-full object-cover"
          />
          {index === 0 && preview.rootAvatar && preview.variantCount > 1 && (
            <span className="absolute top-1.5 left-1.5 text-[8px] font-mono font-bold uppercase tracking-wider bg-slate-950/85 text-[#00e59b] border border-[#00e59b]/25 px-1.5 py-0.5 rounded">
              Base
            </span>
          )}
        </div>
      ))}
      {tiles.length === 3 && <div className="bg-slate-900/80" />}
    </div>
  );
};

export const CollectionPreviewCard: React.FC<CollectionPreviewCardProps> = ({
  preview,
  onOpen,
  isOnDiscover = false,
}) => {
  const isEmpty = preview.avatars.length === 0;
  const isMultiVariant = preview.isMultiVariant && preview.variantCount > 1;

  return (
    <button
      type="button"
      onClick={() => onOpen(preview.id)}
      disabled={isEmpty}
      className={`group w-full text-left rounded-2xl border overflow-hidden transition duration-200 flex flex-col
        ${isEmpty
          ? 'border-slate-800/80 bg-slate-900/40 opacity-60 cursor-not-allowed'
          : 'border-slate-800 bg-slate-900 hover:border-[#00e59b]/40 hover:shadow-lg hover:shadow-emerald-950/20 cursor-pointer'
        }`}
      aria-label={`Open ${preview.label}, ${preview.avatars.length} avatars`}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-950">
        <PreviewMosaic preview={preview} />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent pointer-events-none" />
        {isMultiVariant && (
          <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-1">
            <div className="flex items-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider text-slate-200 bg-slate-950/85 border border-slate-700 px-2 py-1 rounded-lg">
              <Layers className="w-3 h-3 text-[#00e59b]" />
              Collection
            </div>
            {isOnDiscover && (
              <div className="flex items-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider text-[#00e59b] bg-emerald-950/90 border border-[#00e59b]/30 px-2 py-1 rounded-lg">
                <Compass className="w-3 h-3" />
                On Discover
              </div>
            )}
          </div>
        )}
        {!isEmpty && (
          <div className="absolute bottom-3 right-3 z-10 w-8 h-8 rounded-full bg-[#05cc47] text-black flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
            <ArrowRight className="w-4 h-4" />
          </div>
        )}
      </div>

      <div className="p-4 space-y-1.5 border-t border-slate-800/80">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-bold text-white line-clamp-2 leading-snug">{preview.label}</h3>
          <span
            className={`shrink-0 text-[10px] font-mono px-2 py-0.5 rounded-full border
              ${isEmpty
                ? 'bg-slate-950 text-slate-500 border-slate-800'
                : 'bg-[#00e59b]/10 text-[#00e59b] border-[#00e59b]/25'
              }`}
          >
            {preview.variantCount}
          </span>
        </div>
        <p className="text-[10px] text-slate-400 leading-relaxed">{preview.subtitle}</p>
        {preview.collectionId && isMultiVariant && (
          <p className="text-[9px] text-slate-600 font-mono truncate" title={preview.collectionId}>
            Batch id · {preview.collectionId.slice(0, 8)}…
          </p>
        )}
        <p className="text-[10px] text-slate-500 font-mono">{formatRelativeTime(preview.updatedAt)}</p>
      </div>
    </button>
  );
};
