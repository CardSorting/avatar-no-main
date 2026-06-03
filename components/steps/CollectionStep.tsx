import React, { useState, useEffect, useMemo, useCallback, useRef, useDeferredValue } from 'react';
import { ArrowLeft, LayoutGrid } from 'lucide-react';
import { Avatar } from '../../types';
import { Button } from '../Button';
import { AvatarDetailsModal } from '../AvatarDetailsModal';
import { Pagination } from '../Pagination';
import { GalleryGrid } from '../GalleryGrid';
import { InspectorPanel } from '../InspectorPanel';
import { CollectionPreviewCard } from '../CollectionPreviewCard';
import {
  ALL_COLLECTION_ID,
  buildCollectionPreviews,
  collectionMatchesSearch,
  getAvatarsInCollection,
  getAvatarDeletionIds,
  getCollectionPreviewLabel,
  normalizeAvatarLineage,
  resolveCollectionRootId,
  STANDALONE_COLLECTION_ID,
} from '../../src/ui/collectionPreviews';

interface CollectionStepProps {
  avatars: Avatar[];
  selectedAvatarId: string | null;
  /** When set (e.g. from Forge), open that avatar's parent collection in detail view */
  focusAvatarId?: string | null;
  onFocusConsumed?: () => void;
  onSelect: (id: string) => void;
  onDeleteAll: () => void;
  onDeleteAvatar?: (id: string) => void;
  onShareToFeed?: (avatar: Avatar) => void;
}

const DEFAULT_ITEMS_PER_PAGE = 12;
const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;
type SortMode = 'newest' | 'oldest';

export const CollectionStep: React.FC<CollectionStepProps> = ({
  avatars,
  selectedAvatarId,
  focusAvatarId,
  onFocusConsumed,
  onSelect,
  onDeleteAll,
  onDeleteAvatar,
  onShareToFeed,
}) => {
  const normalizedAvatars = useMemo(() => normalizeAvatarLineage(avatars), [avatars]);
  const [currentPage, setCurrentPage] = useState(1);
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [activeCollectionId, setActiveCollectionId] = useState<string>(ALL_COLLECTION_ID);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [itemsPerPage, setItemsPerPage] = useState(DEFAULT_ITEMS_PER_PAGE);
  const [collectionView, setCollectionView] = useState<'overview' | 'detail'>('overview');
  const downloadQueueRef = useRef<string[]>([]);
  const downloadTimerRef = useRef<number | null>(null);
  const deferredSearchQuery = useDeferredValue(searchQuery);

  const avatarById = useMemo(() => {
    return new Map(normalizedAvatars.map((avatar) => [avatar.id, avatar]));
  }, [normalizedAvatars]);
  const avatarByIdRef = useRef(avatarById);

  useEffect(() => {
    avatarByIdRef.current = avatarById;
  }, [avatarById]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeCollectionId, deferredSearchQuery, sortMode, itemsPerPage]);

  useEffect(() => {
    setSelectedIds((currentIds) => currentIds.filter((id) => avatarById.has(id)));
  }, [avatarById]);

  useEffect(() => {
    return () => {
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
      }
      downloadTimerRef.current = null;
      downloadQueueRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (selectedAvatarId && !isMultiSelectMode) {
      setSelectedIds([selectedAvatarId]);
    } else if (!selectedAvatarId && !isMultiSelectMode) {
      setSelectedIds([]);
    }
  }, [selectedAvatarId, isMultiSelectMode]);

  useEffect(() => {
    if (!focusAvatarId) return;
    const avatar = avatarById.get(focusAvatarId);
    if (!avatar) return;

    const rootId = resolveCollectionRootId(avatar, avatarById);
    setActiveCollectionId(rootId);
    setCollectionView('detail');
    setCurrentPage(1);
    onFocusConsumed?.();
  }, [focusAvatarId, avatarById, onFocusConsumed]);

  const collectionPreviews = useMemo(
    () => buildCollectionPreviews(normalizedAvatars),
    [normalizedAvatars]
  );
  const normalizedSearch = deferredSearchQuery.trim().toLowerCase();

  const visibleCollectionPreviews = useMemo(
    () =>
      collectionPreviews.filter((preview) => collectionMatchesSearch(preview, normalizedSearch)),
    [collectionPreviews, normalizedSearch]
  );

  const activeCollectionLabel = useMemo(
    () => getCollectionPreviewLabel(activeCollectionId, normalizedAvatars),
    [activeCollectionId, normalizedAvatars]
  );

  const filteredAvatars = useMemo(() => {
    const inCollection = getAvatarsInCollection(normalizedAvatars, activeCollectionId);
    const normalizedSearchValue = deferredSearchQuery.trim().toLowerCase();

    const filtered = !normalizedSearchValue
      ? inCollection
      : inCollection.filter((avatar) => avatar.prompt.toLowerCase().includes(normalizedSearchValue));

    return [...filtered].sort((a, b) => {
      if (sortMode === 'oldest') return a.createdAt - b.createdAt;
      return b.createdAt - a.createdAt;
    });
  }, [activeCollectionId, normalizedAvatars, deferredSearchQuery, sortMode]);

  const totalPages = Math.ceil(filteredAvatars.length / itemsPerPage);
  const paginatedAvatars = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredAvatars.slice(start, start + itemsPerPage);
  }, [filteredAvatars, currentPage, itemsPerPage]);
  const visibleAvatarIds = useMemo(() => paginatedAvatars.map((avatar) => avatar.id), [paginatedAvatars]);
  const hasActiveFilters = searchQuery.trim().length > 0;

  const resultStart = filteredAvatars.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const resultEnd = Math.min(currentPage * itemsPerPage, filteredAvatars.length);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(1, totalPages)));
  }, [totalPages]);

  const handleOpenCollection = useCallback((collectionId: string) => {
    setActiveCollectionId(collectionId);
    setCollectionView('detail');
    setCurrentPage(1);
    setSelectedIds([]);
    onSelect('');
  }, [onSelect]);

  const handleBackToOverview = useCallback(() => {
    setCollectionView('overview');
    setActiveCollectionId(ALL_COLLECTION_ID);
    setCurrentPage(1);
  }, []);

  const handleToggleSelect = useCallback((id: string) => {
    if (isMultiSelectMode) {
      setSelectedIds((prev) => {
        const nextSelected = new Set(prev);
        if (nextSelected.has(id)) {
          nextSelected.delete(id);
          const updated = Array.from(nextSelected);
          if (updated.length === 0) onSelect('');
          return updated;
        }
        nextSelected.add(id);
        return Array.from(nextSelected);
      });
    } else {
      onSelect(id);
    }
  }, [isMultiSelectMode, onSelect]);

  const handleModeToggle = useCallback(() => {
    const newMode = !isMultiSelectMode;
    setIsMultiSelectMode(newMode);
    if (!newMode && selectedIds.length > 0) {
      onSelect(selectedIds[0]);
    }
  }, [isMultiSelectMode, onSelect, selectedIds]);

  const handleClearFilters = useCallback(() => {
    setSearchQuery('');
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedIds([]);
    onSelect('');
  }, [onSelect]);

  const handleSelectVisible = useCallback(() => {
    setIsMultiSelectMode(true);
    setSelectedIds((currentIds) => {
      const nextSelected = new Set(currentIds);
      visibleAvatarIds.forEach((id) => nextSelected.add(id));
      return Array.from(nextSelected);
    });
  }, [visibleAvatarIds]);

  const runNextDownload = useCallback(() => {
    const nextId = downloadQueueRef.current.shift();
    if (!nextId) {
      downloadTimerRef.current = null;
      return;
    }

    const avatar = avatarByIdRef.current.get(nextId);
    if (avatar) {
      const link = document.createElement('a');
      link.href = avatar.imageData;
      link.download = `nano-banana-${avatar.id.slice(0, 6)}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    downloadTimerRef.current = window.setTimeout(runNextDownload, 500);
  }, []);

  const handleBatchDownload = useCallback((ids: string[]) => {
    if (downloadTimerRef.current !== null) {
      window.clearTimeout(downloadTimerRef.current);
      downloadTimerRef.current = null;
    }

    downloadQueueRef.current = ids.filter((id) => avatarByIdRef.current.has(id));
    runNextDownload();
  }, [runNextDownload]);

  const handleBatchDelete = useCallback((ids: string[]) => {
    if (ids.length === normalizedAvatars.length) {
      onDeleteAll();
      setSelectedIds([]);
      return;
    }

    if (onDeleteAvatar) {
      const deleteScope = new Set<string>();
      ids.forEach((id) => {
        getAvatarDeletionIds(normalizedAvatars, id).forEach((avatarId) => deleteScope.add(avatarId));
      });
      deleteScope.forEach((id) => onDeleteAvatar(id));
    }
    setSelectedIds([]);
    onSelect('');
  }, [normalizedAvatars.length, onDeleteAll, onDeleteAvatar, onSelect]);

  const activeAvatarForModal = selectedIds.length === 1 ? avatarById.get(selectedIds[0]) || null : null;
  const isOverview = collectionView === 'overview';
  const multiVariantCollectionCount = visibleCollectionPreviews.filter(
    (preview) => preview.isMultiVariant && preview.id !== ALL_COLLECTION_ID
  ).length;
  const hasStandaloneBucket = visibleCollectionPreviews.some(
    (preview) => preview.id === STANDALONE_COLLECTION_ID && preview.avatars.length > 0
  );

  return (
    <div className="flex flex-col-reverse lg:flex-row gap-8 items-start animate-fade-in pb-12 w-full">
      <div className="flex-1 w-full flex flex-col">
        <div className="flex flex-col gap-3 mb-6 bg-slate-900/50 p-3 rounded-xl border border-slate-800/50">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 pl-2 min-w-0">
              {!isOverview && (
                <button
                  type="button"
                  onClick={handleBackToOverview}
                  className="shrink-0 flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition rounded-lg px-2 py-1.5 hover:bg-slate-800"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Collections
                </button>
              )}
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-white tracking-tight truncate">
                  {isOverview ? 'Collections' : activeCollectionLabel}
                </h2>
                <span className="text-xs font-mono text-slate-500">
                  {isOverview
                    ? `${multiVariantCollectionCount} variant collection${multiVariantCollectionCount === 1 ? '' : 's'}${hasStandaloneBucket ? ' · standalone bucket' : ''} · ${normalizedAvatars.length} avatars`
                    : `${filteredAvatars.length} in this collection`}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {hasActiveFilters && (
                <Button variant="ghost" onClick={handleClearFilters} className="text-xs px-3 py-1.5">
                  Clear Search
                </Button>
              )}
              {!isOverview && (
                <Button
                  variant="ghost"
                  onClick={handleBackToOverview}
                  className="text-xs px-3 py-1.5 hidden sm:inline-flex items-center gap-1"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  All collections
                </Button>
              )}
              {!isOverview && (
                <Button
                  variant={isMultiSelectMode ? 'primary' : 'secondary'}
                  onClick={handleModeToggle}
                  className="text-xs px-3 py-1.5"
                >
                  {isMultiSelectMode ? 'Done Selecting' : 'Select Multiple'}
                </Button>
              )}
            </div>
          </div>

          <div
            className={
              isOverview
                ? 'grid grid-cols-1 gap-2'
                : 'grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_160px_130px] gap-2'
            }
          >
            <label className="relative block">
              <span className="sr-only">Search collections</span>
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={
                  isOverview ? 'Search parent collections' : 'Search prompts in this collection'
                }
                className="w-full h-10 rounded-lg border border-slate-800 bg-slate-950 px-3 pr-9 text-sm text-slate-200 placeholder:text-slate-600 outline-none focus:border-[#00e59b] focus:ring-2 focus:ring-[#00e59b]/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 rounded-md text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                  aria-label="Clear search"
                >
                  x
                </button>
              )}
            </label>

            {!isOverview && (
              <>
                <label>
                  <span className="sr-only">Sort avatars</span>
                  <select
                    value={sortMode}
                    onChange={(event) => setSortMode(event.target.value as SortMode)}
                    className="h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-200 outline-none focus:border-[#00e59b] focus:ring-2 focus:ring-[#00e59b]/20"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                  </select>
                </label>

                <label>
                  <span className="sr-only">Items per page</span>
                  <select
                    value={itemsPerPage}
                    onChange={(event) => setItemsPerPage(Number(event.target.value))}
                    className="h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-200 outline-none focus:border-[#00e59b] focus:ring-2 focus:ring-[#00e59b]/20"
                  >
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>
                        {size} / page
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
        </div>

        {isOverview ? (
          <>
            {normalizedAvatars.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center border-2 border-dashed border-slate-800 rounded-3xl bg-slate-900/50">
                <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mb-4 shadow-xl">
                  <LayoutGrid className="w-8 h-8 text-slate-500" />
                </div>
                <h3 className="text-lg font-bold text-slate-300 mb-2">No Collections Yet</h3>
                <p className="text-slate-500 text-sm max-w-xs mx-auto">
                  Generate a base avatar in Forge, then add style variants to build a collection.
                </p>
              </div>
            ) : visibleCollectionPreviews.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center border-2 border-dashed border-slate-800 rounded-3xl bg-slate-900/50">
                <h3 className="text-lg font-bold text-slate-300 mb-2">No Matching Collections</h3>
                <p className="text-slate-500 text-sm max-w-xs mx-auto mb-4">Try a different search term.</p>
                <Button variant="secondary" onClick={handleClearFilters} className="text-xs px-3 py-1.5">
                  Clear Search
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {visibleCollectionPreviews.map((preview) => (
                  <CollectionPreviewCard
                    key={preview.id}
                    preview={preview}
                    onOpen={handleOpenCollection}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Showing <span className="text-slate-300">{resultStart}-{resultEnd}</span> of{' '}
                <span className="text-slate-300">{filteredAvatars.length}</span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {paginatedAvatars.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSelectVisible}
                    className="text-slate-400 hover:text-slate-200 underline-offset-4 hover:underline"
                  >
                    Select visible
                  </button>
                )}
                {selectedIds.length > 0 && (
                  <>
                    <span className="font-mono text-[#00e59b]">{selectedIds.length} selected</span>
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      className="text-slate-400 hover:text-slate-200 underline-offset-4 hover:underline"
                    >
                      Clear selection
                    </button>
                  </>
                )}
              </span>
            </div>
            {normalizedAvatars.length > 0 && filteredAvatars.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center border-2 border-dashed border-slate-800 rounded-3xl bg-slate-900/50">
                <h3 className="text-lg font-bold text-slate-300 mb-2">No Matching Avatars</h3>
                <p className="text-slate-500 text-sm max-w-xs mx-auto mb-4">Try a different search.</p>
                <Button variant="secondary" onClick={handleClearFilters} className="text-xs px-3 py-1.5">
                  Clear Search
                </Button>
              </div>
            ) : (
              <GalleryGrid
                avatars={paginatedAvatars}
                selectedIds={selectedIds}
                isMultiSelectMode={isMultiSelectMode}
                onToggleSelect={handleToggleSelect}
                rootAvatarId={
                  activeCollectionId === ALL_COLLECTION_ID ||
                  activeCollectionId === STANDALONE_COLLECTION_ID
                    ? null
                    : activeCollectionId
                }
              />
            )}

            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </div>

      {!isOverview && (
        <div className="w-full lg:w-[380px] lg:sticky lg:top-8 shrink-0 flex flex-col gap-4">
          <InspectorPanel
            selectedIds={selectedIds}
            avatarById={avatarById}
            onClose={handleClearSelection}
            onDelete={handleBatchDelete}
            onDownload={handleBatchDownload}
            onViewDetails={(id) => {
              if (!selectedIds.includes(id)) onSelect(id);
              setIsDetailsOpen(true);
            }}
            onShareToFeed={onShareToFeed}
          />
        </div>
      )}

      <AvatarDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
        avatar={activeAvatarForModal}
      />
    </div>
  );
};
