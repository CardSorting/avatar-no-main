import React, { useMemo } from 'react';
import { Avatar } from '@/src/domain/models/Avatar';
import { Button } from './Button';
import { ManagedImage } from './ManagedImage';
import {
  getAvatarDeletionIds,
  isCollectionBase,
  normalizeAvatarLineage,
  getCollectionContext,
  getCollectionDetailPath,
  resolveCollectionRootId,
} from '../src/ui/collectionPreviews';

interface InspectorPanelProps {
  selectedIds: string[];
  avatarById: ReadonlyMap<string, Avatar>;
  onClose: () => void;
  onDelete: (ids: string[]) => void;
  onDownload: (ids: string[]) => void;
  onViewDetails: (id: string) => void;
  onShareToFeed?: (avatar: Avatar) => void;
  onPublishCollection?: () => void;
  onViewCollectionBase?: (baseId: string) => void;
  onAddVariantsInForge?: () => void;
  collectionRootId?: string;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  selectedIds,
  avatarById,
  onClose,
  onDelete,
  onDownload,
  onViewDetails,
  onShareToFeed,
  onPublishCollection,
  onViewCollectionBase,
  onAddVariantsInForge,
  collectionRootId,
}) => {
  const normalizedById = useMemo(() => {
    const avatars = normalizeAvatarLineage([...avatarById.values()]);
    return new Map(avatars.map((avatar) => [avatar.id, avatar]));
  }, [avatarById]);

  const previewAvatars = useMemo(() => {
    return selectedIds
      .slice(0, 9)
      .map((id) => normalizedById.get(id))
      .filter((avatar): avatar is Avatar => Boolean(avatar));
  }, [normalizedById, selectedIds]);

  const count = selectedIds.length;
  const isBatch = count > 1;
  const primaryAvatar = selectedIds.length > 0 ? normalizedById.get(selectedIds[0]) : undefined;
  const parentAvatar = primaryAvatar?.parentId
    ? normalizedById.get(primaryAvatar.parentId)
    : undefined;

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (count === 0 || !primaryAvatar) {
    return (
      <div className="bg-slate-800/60 backdrop-blur-md border border-slate-700/60 rounded-2xl h-[400px] flex flex-col items-center justify-center p-8 text-center text-slate-500 shadow-xl">
        <div className="w-16 h-16 bg-slate-800/50 rounded-full flex items-center justify-center mb-4">
          <svg className="w-8 h-8 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
          </svg>
        </div>
        <p className="text-sm font-medium">Select an item to inspect</p>
        <p className="text-xs opacity-70 mt-1">Click multiple items to batch action</p>
      </div>
    );
  }

  const allAvatars = [...normalizedById.values()];
  const collectionContext = getCollectionContext(primaryAvatar, allAvatars);
  const rootId = collectionContext.rootId;
  const collectionSize = collectionContext.memberCount;
  const isBase = isCollectionBase(primaryAvatar, normalizedById);
  const deleteIds = getAvatarDeletionIds(allAvatars, primaryAvatar.id);
  const cascadeDelete = deleteIds.length > 1;

  if (isBatch) {
    return (
      <div className="bg-slate-800/60 backdrop-blur-md border border-slate-700/60 rounded-2xl overflow-hidden shadow-2xl flex flex-col animate-slide-in-right">
        <div className="p-4 border-b border-slate-700/50 bg-[#00e59b]/5 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[#00e59b]">Batch Selection</span>
          <span className="text-[10px] font-mono text-[#00e59b] bg-[#00e59b]/15 px-2 py-0.5 rounded-full">{count} items</span>
        </div>

        <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">
          <div className="grid grid-cols-3 gap-2 mb-6">
            {previewAvatars.map((avatar) => (
              <ManagedImage
                key={avatar.id}
                src={avatar.imageData}
                alt=""
                className="w-full h-full object-cover rounded-md aspect-square border border-slate-600/50"
              />
            ))}
            {count > 9 && (
              <div className="bg-slate-800 rounded-md flex items-center justify-center border border-slate-700 text-xs text-slate-400">
                +{count - 9}
              </div>
            )}
          </div>
          <p className="text-sm text-slate-300 text-center mb-6">
            You have selected {count} avatars from this collection. Download or delete them in bulk.
          </p>
        </div>

        <div className="p-5 border-t border-slate-700/50 bg-slate-900/30 flex flex-col gap-3">
          <Button variant="primary" onClick={() => onDownload(selectedIds)} className="w-full justify-center">
            Download {count} Images
          </Button>
          <Button variant="danger" onClick={() => onDelete(selectedIds)} className="w-full justify-center">
            Delete Selection
          </Button>
          <Button variant="ghost" onClick={onClose} className="w-full justify-center text-xs">
            Clear Selection
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-800/60 backdrop-blur-md border border-slate-700/60 rounded-2xl overflow-hidden shadow-2xl animate-slide-in-right">
      <div className="p-4 border-b border-slate-700/50 bg-slate-900/50 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Inspector</span>
        <span className="text-[10px] font-mono text-slate-500 truncate max-w-[150px]">ID: {primaryAvatar.id}</span>
      </div>

      <div className="p-6 bg-slate-900/30 flex justify-center border-b border-slate-700/50">
        <div
          className="relative rounded-lg overflow-hidden shadow-lg cursor-zoom-in ring-1 ring-white/10 group bg-black"
          onClick={() => onViewDetails(primaryAvatar.id)}
        >
          <ManagedImage
            src={primaryAvatar.imageData}
            alt="Preview"
            className="max-h-[250px] object-contain"
            loading="eager"
          />
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <span className="text-white text-sm font-medium flex items-center gap-2">Zoom</span>
          </div>
        </div>
      </div>

      <div className="p-5 space-y-6">
        <div className="space-y-2">
          <label className="text-xs text-[#00e59b] font-semibold uppercase tracking-wider">Prompt</label>
          <div className="bg-slate-950 p-3 rounded-lg border border-slate-800/80">
            <p className="text-xs text-slate-300 leading-relaxed max-h-[100px] overflow-y-auto custom-scrollbar italic">
              "{primaryAvatar.prompt}"
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-slate-950/80 px-3 py-2.5 space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Collection</p>
          <p className="text-xs text-slate-300">
            {collectionSize} avatar{collectionSize === 1 ? '' : 's'} in this parent group
          </p>
          <p className="text-[10px] text-slate-500">
            {isBase ? 'This is the base avatar for the collection.' : 'Style variant linked to the base avatar.'}
          </p>
          <div className="flex flex-wrap gap-3 pt-0.5">
            {collectionContext.variantCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (typeof window === 'undefined') return;
                  const url = `${window.location.origin}${getCollectionDetailPath(rootId, {
                    focusAvatarId: primaryAvatar.id,
                  })}`;
                  void navigator.clipboard.writeText(url);
                }}
                className="text-[10px] text-[#00e59b] hover:text-emerald-300 underline underline-offset-2"
              >
                Copy collection link
              </button>
            )}
            {onAddVariantsInForge && collectionRootId && (
              <button
                type="button"
                onClick={onAddVariantsInForge}
                className="text-[10px] text-[#00e59b] hover:text-emerald-300 underline underline-offset-2"
              >
                Add variants in Forge
              </button>
            )}
          </div>
        </div>

        {parentAvatar && (
          <div className="space-y-2 pt-2 border-t border-slate-700/30">
            <label className="text-xs text-[#00e59b] font-semibold uppercase tracking-wider block">
              Parent Avatar
            </label>
            <div className="flex gap-3 items-center bg-slate-950 p-3 rounded-lg border border-slate-800/80">
              <ManagedImage
                src={parentAvatar.imageData}
                alt={parentAvatar.prompt}
                className="w-14 h-14 rounded-lg object-cover border border-slate-700 shrink-0"
              />
              <p className="text-[10px] text-slate-400 leading-relaxed line-clamp-3">{parentAvatar.prompt}</p>
            </div>
            {onViewCollectionBase && rootId !== primaryAvatar.id && (
              <Button
                variant="ghost"
                onClick={() => onViewCollectionBase(rootId)}
                className="w-full justify-center text-xs text-slate-400 hover:text-white"
              >
                View collection base
              </Button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-700/30">
          <div>
            <span className="block text-[10px] uppercase text-slate-500 font-bold mb-1">Created</span>
            <span className="text-xs text-slate-300 font-mono">{formatDate(primaryAvatar.createdAt)}</span>
          </div>
          <div>
            <span className="block text-[10px] uppercase text-slate-500 font-bold mb-1">Role</span>
            <span className="text-xs text-slate-300 font-mono">
              {primaryAvatar.parentId ? 'Style variant' : 'Collection base'}
            </span>
          </div>
        </div>

        {cascadeDelete && (
          <p className="text-[10px] text-amber-400/90 leading-relaxed border border-amber-500/20 bg-amber-950/20 rounded-lg px-3 py-2">
            Deleting this base avatar will also remove {deleteIds.length - 1} linked style variant
            {deleteIds.length - 1 === 1 ? '' : 's'} from your library.
          </p>
        )}

        <div className="flex flex-col gap-3 pt-4">
          {onPublishCollection && (
            <Button
              onClick={onPublishCollection}
              variant="secondary"
              className="w-full justify-center text-xs border border-emerald-500/30 text-emerald-300 hover:bg-emerald-950/30 flex items-center justify-center gap-1.5 py-2.5"
            >
              <span>Publish collection to Discover</span>
            </Button>
          )}
          {onShareToFeed && (
            <Button
              onClick={() => onShareToFeed(primaryAvatar)}
              variant="secondary"
              className="w-full justify-center text-xs border border-[#00e59b]/30 text-[#00e59b] hover:bg-[#00e59b]/10 flex items-center justify-center gap-1.5 py-2.5"
            >
              <span>Publish Generated Avatar</span>
            </Button>
          )}
          <div className="flex gap-2">
            <Button
              onClick={() => onDownload([primaryAvatar.id])}
              variant="secondary"
              className="flex-1 justify-center text-xs"
            >
              Download
            </Button>
            <Button
              onClick={() => onDelete([primaryAvatar.id])}
              variant="danger"
              className="flex-1 justify-center text-xs"
            >
              {cascadeDelete ? `Delete ${deleteIds.length}` : 'Delete'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
