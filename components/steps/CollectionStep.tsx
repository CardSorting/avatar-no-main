'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef, useDeferredValue } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Compass, Download, LayoutGrid, Link2, Sparkles, Trash2 } from 'lucide-react';
import { getPublicCollectionPath, isPublicCollectionPublishable } from '../../src/ui/publicCollections';
import { usePublishedCollectionRoots } from '../../src/ui/hooks/usePublishedCollectionRoots';
import { Avatar } from '@/src/domain/models/Avatar';
import { Button } from '../Button';
import { AvatarDetailsModal } from '../AvatarDetailsModal';
import { Pagination } from '../Pagination';
import { GalleryGrid } from '../GalleryGrid';
import { InspectorPanel } from '../InspectorPanel';
import { CollectionPreviewCard } from '../CollectionPreviewCard';
import { ManagedImage } from '../ManagedImage';
import {
  ALL_COLLECTION_ID,
  buildCollectionPreviews,
  collectionMatchesSearch,
  getAvatarDeletionIds,
  getCollectionDetailPath,
  getCollectionMemberIds,
  getCollectionPreviewLabel,
  countLineageRepairTargets,
  getLineageHealthIssues,
  normalizeAvatarLineage,
  partitionCollectionPreviews,
  resolveCollectionRootId,
  sortCollectionMembersBaseFirst,
  STANDALONE_COLLECTION_ID,
} from '../../src/ui/collectionPreviews';
import { useCollectionMembers } from '../../src/ui/hooks/useCollectionMembers';
import { CollectionMemberStrip } from '../CollectionMemberStrip';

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
  onPublishCollection?: (rootId: string, avatars: Avatar[]) => void;
  onMergeRemoteAvatars?: (avatars: Avatar[]) => void;
  onAddVariantsInForge?: (baseAvatarId: string) => void;
  onRefreshLibrary?: () => Promise<void | number>;
}

const DEFAULT_ITEMS_PER_PAGE = 12;
const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;
type SortMode = 'base-first' | 'newest' | 'oldest';

export const CollectionStep: React.FC<CollectionStepProps> = ({
  avatars,
  selectedAvatarId,
  focusAvatarId,
  onFocusConsumed,
  onSelect,
  onDeleteAll,
  onDeleteAvatar,
  onShareToFeed,
  onPublishCollection,
  onMergeRemoteAvatars,
  onAddVariantsInForge,
  onRefreshLibrary,
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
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
  const [studioCopyState, setStudioCopyState] = useState<'idle' | 'copied'>('idle');
  const [discoverCopyState, setDiscoverCopyState] = useState<'idle' | 'copied'>('idle');
  const [publishState, setPublishState] = useState<'idle' | 'working' | 'done'>('idle');
  const [repairState, setRepairState] = useState<'idle' | 'working' | 'done'>('idle');
  const downloadQueueRef = useRef<string[]>([]);
  const downloadTimerRef = useRef<number | null>(null);
  const mergedRemoteIdsRef = useRef<Set<string>>(new Set());
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const { isPublished, markPublished, refresh: refreshPublishedRoots } =
    usePublishedCollectionRoots();

  const avatarById = useMemo(() => {
    return new Map(normalizedAvatars.map((avatar) => [avatar.id, avatar]));
  }, [normalizedAvatars]);

  const isOverview = collectionView === 'overview';
  const isVariantCollection =
    activeCollectionId !== ALL_COLLECTION_ID &&
    activeCollectionId !== STANDALONE_COLLECTION_ID;

  const {
    members: collectionMembers,
    remoteMembers,
    loading: collectionLoading,
    error: collectionSyncError,
    syncedFromFirestore,
    isLive,
    retry: retryCollectionSync,
  } = useCollectionMembers(activeCollectionId, normalizedAvatars, !isOverview);

  const syncCollectionUrl = useCallback(
    (rootId: string | null, view: 'overview' | 'detail') => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('focus');
      if (view === 'overview' || !rootId || rootId === ALL_COLLECTION_ID) {
        params.delete('collection');
      } else {
        params.set('collection', rootId);
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const collectionBaseAvatar = useMemo(() => {
    if (!isVariantCollection) return null;
    return (
      collectionMembers.find((avatar) => avatar.id === activeCollectionId) ??
      collectionMembers[0] ??
      null
    );
  }, [activeCollectionId, collectionMembers, isVariantCollection]);

  const effectiveAvatarById = useMemo(() => {
    if (isOverview) return avatarById;
    const merged = normalizeAvatarLineage([
      ...normalizedAvatars,
      ...collectionMembers,
    ]);
    return new Map(merged.map((avatar) => [avatar.id, avatar]));
  }, [avatarById, collectionMembers, isOverview, normalizedAvatars]);

  const avatarByIdRef = useRef(effectiveAvatarById);

  useEffect(() => {
    avatarByIdRef.current = effectiveAvatarById;
  }, [effectiveAvatarById]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeCollectionId, deferredSearchQuery, sortMode, itemsPerPage]);

  useEffect(() => {
    setSelectedIds((currentIds) => currentIds.filter((id) => effectiveAvatarById.has(id)));
  }, [effectiveAvatarById]);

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
    if (focusAvatarId) return;

    const focusParam = searchParams.get('focus');
    const collectionParam = searchParams.get('collection');

    if (focusParam) {
      const avatar = avatarById.get(focusParam);
      if (!avatar) return;
      const rootId = resolveCollectionRootId(avatar, avatarById);
      if (activeCollectionId === rootId && collectionView === 'detail') return;
      setActiveCollectionId(rootId);
      setCollectionView('detail');
      setCurrentPage(1);
      setSortMode(
        rootId !== ALL_COLLECTION_ID && rootId !== STANDALONE_COLLECTION_ID
          ? 'base-first'
          : 'newest'
      );
      return;
    }

    if (collectionParam) {
      if (activeCollectionId === collectionParam && collectionView === 'detail') return;
      setActiveCollectionId(collectionParam);
      setCollectionView('detail');
      setCurrentPage(1);
      if (
        collectionParam !== ALL_COLLECTION_ID &&
        collectionParam !== STANDALONE_COLLECTION_ID
      ) {
        setSortMode('base-first');
      }
      return;
    }

    if (collectionView === 'detail' && !collectionParam && !focusParam) {
      setCollectionView('overview');
      setActiveCollectionId(ALL_COLLECTION_ID);
    }
  }, [searchParams, focusAvatarId, avatarById, activeCollectionId, collectionView]);

  useEffect(() => {
    if (!focusAvatarId) return;
    const avatar = avatarById.get(focusAvatarId);
    if (!avatar) return;

    const rootId = resolveCollectionRootId(avatar, avatarById);
    setActiveCollectionId(rootId);
    setCollectionView('detail');
    setCurrentPage(1);
    setSortMode(
      rootId !== ALL_COLLECTION_ID && rootId !== STANDALONE_COLLECTION_ID
        ? 'base-first'
        : 'newest'
    );
    syncCollectionUrl(rootId, 'detail');
    onFocusConsumed?.();
  }, [focusAvatarId, avatarById, onFocusConsumed, syncCollectionUrl]);

  useEffect(() => {
    if (!onMergeRemoteAvatars || isOverview || !remoteMembers?.length) return;

    const newlyDiscovered = remoteMembers.filter(
      (avatar) => !mergedRemoteIdsRef.current.has(avatar.id)
    );
    if (newlyDiscovered.length === 0) return;

    newlyDiscovered.forEach((avatar) => mergedRemoteIdsRef.current.add(avatar.id));
    onMergeRemoteAvatars(newlyDiscovered);
  }, [remoteMembers, onMergeRemoteAvatars, isOverview]);

  useEffect(() => {
    mergedRemoteIdsRef.current = new Set(normalizedAvatars.map((avatar) => avatar.id));
  }, [activeCollectionId]);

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

  const { all: allPreview, variantCollections, standalone: standalonePreview } = useMemo(
    () => partitionCollectionPreviews(visibleCollectionPreviews),
    [visibleCollectionPreviews]
  );

  const activeCollectionLabel = useMemo(
    () => getCollectionPreviewLabel(activeCollectionId, normalizedAvatars),
    [activeCollectionId, normalizedAvatars]
  );

  const filteredAvatars = useMemo(() => {
    const normalizedSearchValue = deferredSearchQuery.trim().toLowerCase();

    const filtered = !normalizedSearchValue
      ? collectionMembers
      : collectionMembers.filter((avatar) =>
          avatar.prompt.toLowerCase().includes(normalizedSearchValue)
        );

    if (sortMode === 'base-first' && isVariantCollection) {
      return sortCollectionMembersBaseFirst(filtered, activeCollectionId);
    }

    return [...filtered].sort((a, b) => {
      if (sortMode === 'oldest') return a.createdAt - b.createdAt;
      return b.createdAt - a.createdAt;
    });
  }, [
    activeCollectionId,
    collectionMembers,
    deferredSearchQuery,
    isVariantCollection,
    sortMode,
  ]);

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

  const syncFocusToUrl = useCallback(
    (avatarId: string | null) => {
      if (!isVariantCollection || isOverview) return;

      const params = new URLSearchParams(searchParams.toString());
      params.set('collection', activeCollectionId);
      if (avatarId) {
        params.set('focus', avatarId);
      } else {
        params.delete('focus');
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [activeCollectionId, isOverview, isVariantCollection, pathname, router, searchParams]
  );

  const handleOpenCollection = useCallback((collectionId: string) => {
    setActiveCollectionId(collectionId);
    setCollectionView('detail');
    setCurrentPage(1);
    setSelectedIds([]);
    setSortMode(
      collectionId !== ALL_COLLECTION_ID && collectionId !== STANDALONE_COLLECTION_ID
        ? 'base-first'
        : 'newest'
    );
    syncCollectionUrl(collectionId, 'detail');
    onSelect('');
  }, [onSelect, syncCollectionUrl]);

  const handleBackToOverview = useCallback(() => {
    setCollectionView('overview');
    setActiveCollectionId(ALL_COLLECTION_ID);
    setCurrentPage(1);
    syncCollectionUrl(null, 'overview');
  }, [syncCollectionUrl]);

  const handleCopyCollectionLink = useCallback(async () => {
    if (typeof window === 'undefined') return;

    const path =
      isVariantCollection && activeCollectionId
        ? getCollectionDetailPath(activeCollectionId)
        : '/dashboard/collections';

    const url = `${window.location.origin}${path}`;

    try {
      await navigator.clipboard.writeText(url);
      setStudioCopyState('copied');
      window.setTimeout(() => setStudioCopyState('idle'), 2000);
    } catch {
      window.prompt('Copy collection link:', url);
    }
  }, [activeCollectionId, isVariantCollection]);

  const publishableCollectionAvatars = useMemo(
    () => [...effectiveAvatarById.values()],
    [effectiveAvatarById]
  );

  const isOnDiscover = isVariantCollection && isPublished(activeCollectionId);

  const canPublishCollection =
    isVariantCollection &&
    isPublicCollectionPublishable(publishableCollectionAvatars.length) &&
    Boolean(onPublishCollection);

  const handlePublishCollection = useCallback(async () => {
    if (!onPublishCollection || !isVariantCollection) return;

    setPublishState('working');
    try {
      await onPublishCollection(activeCollectionId, publishableCollectionAvatars);
      markPublished(activeCollectionId);
      void refreshPublishedRoots();
      setPublishState('done');
      window.setTimeout(() => setPublishState('idle'), 2500);
    } catch {
      setPublishState('idle');
    }
  }, [
    activeCollectionId,
    isVariantCollection,
    markPublished,
    onPublishCollection,
    publishableCollectionAvatars,
    refreshPublishedRoots,
  ]);

  const handleCopyDiscoverLink = useCallback(async () => {
    if (typeof window === 'undefined' || !isVariantCollection) return;
    const url = `${window.location.origin}${getPublicCollectionPath(activeCollectionId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setDiscoverCopyState('copied');
      window.setTimeout(() => setDiscoverCopyState('idle'), 2000);
    } catch {
      window.prompt('Copy public Discover link:', url);
    }
  }, [activeCollectionId, isVariantCollection]);

  const handleDeleteEntireCollection = useCallback(() => {
    if (!onDeleteAvatar || !isVariantCollection) return;

    const memberIds = getCollectionMemberIds(
      [...effectiveAvatarById.values()],
      activeCollectionId
    );
    if (memberIds.length === 0) return;

    const confirmed = window.confirm(
      `Delete this entire collection (${memberIds.length} avatar${memberIds.length === 1 ? '' : 's'})? This cannot be undone.`
    );
    if (!confirmed) return;

    const deleteScope = new Set<string>();
    const avatarsForDelete = [...effectiveAvatarById.values()];
    memberIds.forEach((id) => {
      getAvatarDeletionIds(avatarsForDelete, id).forEach((avatarId) => deleteScope.add(avatarId));
    });
    deleteScope.forEach((id) => onDeleteAvatar(id));
    setSelectedIds([]);
    onSelect('');
    handleBackToOverview();
  }, [
    activeCollectionId,
    effectiveAvatarById,
    handleBackToOverview,
    isVariantCollection,
    onDeleteAvatar,
    onSelect,
  ]);

  const handleToggleSelect = useCallback((id: string) => {
    if (isMultiSelectMode) {
      setSelectedIds((prev) => {
        const nextSelected = new Set(prev);
        if (nextSelected.has(id)) {
          nextSelected.delete(id);
          const updated = Array.from(nextSelected);
          if (updated.length === 0) {
            onSelect('');
            syncFocusToUrl(null);
          }
          return updated;
        }
        nextSelected.add(id);
        return Array.from(nextSelected);
      });
    } else {
      onSelect(id);
      syncFocusToUrl(id);
    }
  }, [isMultiSelectMode, onSelect, syncFocusToUrl]);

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

  const handleDownloadEntireCollection = useCallback(() => {
    if (collectionMembers.length === 0) return;
    handleBatchDownload(collectionMembers.map((avatar) => avatar.id));
  }, [collectionMembers, handleBatchDownload]);

  const handleBatchDelete = useCallback((ids: string[]) => {
    const deleteScope = new Set<string>();
    const avatarsForDelete = [...effectiveAvatarById.values()];
    ids.forEach((id) => {
      getAvatarDeletionIds(avatarsForDelete, id).forEach((avatarId) => deleteScope.add(avatarId));
    });

    const libraryIds = new Set(normalizedAvatars.map((avatar) => avatar.id));
    if (
      deleteScope.size > 0 &&
      deleteScope.size === libraryIds.size &&
      [...deleteScope].every((id) => libraryIds.has(id))
    ) {
      onDeleteAll();
      setSelectedIds([]);
      return;
    }

    if (onDeleteAvatar) {
      deleteScope.forEach((id) => onDeleteAvatar(id));
    }
    setSelectedIds([]);
    onSelect('');
  }, [effectiveAvatarById, normalizedAvatars, onDeleteAll, onDeleteAvatar, onSelect]);

  const activeAvatarForModal =
    selectedIds.length === 1 ? effectiveAvatarById.get(selectedIds[0]) || null : null;
  const multiVariantCollectionCount = variantCollections.length;
  const hasStandaloneBucket = Boolean(standalonePreview?.avatars.length);
  const lineageHealthIssues = useMemo(
    () => getLineageHealthIssues(normalizedAvatars),
    [normalizedAvatars]
  );
  const lineageRepairTargets = useMemo(
    () => countLineageRepairTargets(normalizedAvatars),
    [normalizedAvatars]
  );

  const handleRepairLibrary = useCallback(async () => {
    if (!onRefreshLibrary) return;
    setRepairState('working');
    try {
      await onRefreshLibrary();
      setRepairState('done');
      window.setTimeout(() => setRepairState('idle'), 2500);
    } catch {
      setRepairState('idle');
    }
  }, [onRefreshLibrary]);

  const variantForgeBaseId = useMemo(() => {
    if (isVariantCollection && collectionBaseAvatar) {
      return collectionBaseAvatar.id;
    }
    if (
      activeCollectionId === STANDALONE_COLLECTION_ID &&
      collectionMembers.length === 1
    ) {
      return collectionMembers[0].id;
    }
    return null;
  }, [
    activeCollectionId,
    collectionBaseAvatar,
    collectionMembers,
    isVariantCollection,
  ]);

  return (
    <div className="flex flex-col-reverse lg:flex-row gap-8 items-start animate-fade-in pb-12 w-full">
      <div className="flex-1 w-full flex flex-col">
        {(lineageHealthIssues.length > 0 || lineageRepairTargets > 0) && (
          <div className="mb-4 rounded-xl border border-amber-500/25 bg-amber-950/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-amber-200/90">
              {lineageHealthIssues.length > 0
                ? `Lineage sync: ${lineageHealthIssues.join(' · ')}. `
                : ''}
              {lineageRepairTargets > 0
                ? `${lineageRepairTargets} avatar${lineageRepairTargets === 1 ? '' : 's'} need lineage alignment (shared collection id). `
                : ''}
              Repair backfills, unifies collection ids per tree, and syncs to Firestore.
            </p>
            {onRefreshLibrary && (
              <Button
                variant="secondary"
                onClick={() => void handleRepairLibrary()}
                disabled={repairState === 'working'}
                className="text-xs px-3 py-1.5"
              >
                {repairState === 'working'
                  ? 'Repairing…'
                  : repairState === 'done'
                    ? 'Repaired'
                    : 'Repair library'}
              </Button>
            )}
          </div>
        )}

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
                    : `${filteredAvatars.length} in this collection${
                        collectionLoading
                          ? ' · syncing…'
                          : isLive
                            ? ' · live'
                            : syncedFromFirestore
                              ? ' · synced'
                              : ''
                      }`}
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
              {!isOverview && onAddVariantsInForge && variantForgeBaseId && (
                <Button
                  variant="primary"
                  onClick={() => onAddVariantsInForge(variantForgeBaseId)}
                  className="text-xs px-3 py-1.5 inline-flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Add variants in Forge
                </Button>
              )}
              {!isOverview && isVariantCollection && (
                <>
                  {canPublishCollection && (
                    <Button
                      variant="secondary"
                      onClick={() => void handlePublishCollection()}
                      disabled={publishState === 'working'}
                      className="text-xs px-3 py-1.5 inline-flex items-center gap-1"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      {publishState === 'working'
                        ? 'Publishing…'
                        : publishState === 'done'
                          ? 'Saved'
                          : isOnDiscover
                            ? 'Update on Discover'
                            : 'Publish to Discover'}
                    </Button>
                  )}
                  {isOnDiscover && (
                    <>
                      <a
                        href={getPublicCollectionPath(activeCollectionId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-[#00e59b] hover:underline inline-flex items-center gap-1 px-2"
                      >
                        View on Discover
                      </a>
                      <Button
                        variant="ghost"
                        onClick={() => void handleCopyDiscoverLink()}
                        className="text-xs px-3 py-1.5 inline-flex items-center gap-1"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        {discoverCopyState === 'copied' ? 'Public link copied' : 'Copy public link'}
                      </Button>
                    </>
                  )}
                  <Button
                    variant="ghost"
                    onClick={handleCopyCollectionLink}
                    className="text-xs px-3 py-1.5 inline-flex items-center gap-1"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    {studioCopyState === 'copied' ? 'Link copied' : 'Copy studio link'}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={handleDownloadEntireCollection}
                    className="text-xs px-3 py-1.5 inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download all
                  </Button>
                  {onDeleteAvatar && (
                    <Button
                      variant="danger"
                      onClick={handleDeleteEntireCollection}
                      className="text-xs px-3 py-1.5 hidden sm:inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete collection
                    </Button>
                  )}
                </>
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

          {!isOverview && isVariantCollection && collectionMembers.length > 1 && (
            <CollectionMemberStrip
              members={collectionMembers}
              rootId={activeCollectionId}
              selectedId={selectedIds[0] ?? selectedAvatarId}
              onSelect={(id) => {
                onSelect(id);
                if (!isMultiSelectMode) setSelectedIds([id]);
              }}
            />
          )}

          {!isOverview && isVariantCollection && collectionBaseAvatar && (
            <div className="flex gap-3 items-center rounded-xl border border-slate-800/80 bg-slate-950/60 p-3">
              <ManagedImage
                src={collectionBaseAvatar.imageData}
                alt={collectionBaseAvatar.prompt}
                className="w-16 h-16 rounded-lg object-cover border border-slate-700 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#00e59b] mb-1">
                  Collection base
                </p>
                <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                  {collectionBaseAvatar.prompt}
                </p>
                <p className="text-[10px] text-slate-500 font-mono mt-1">
                  {collectionMembers.length} avatars ·{' '}
                  {Math.max(0, collectionMembers.length - 1)} style variant
                  {collectionMembers.length - 1 === 1 ? '' : 's'}
                </p>
              </div>
            </div>
          )}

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
                    {isVariantCollection && (
                      <option value="base-first">Base first, then oldest</option>
                    )}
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
              <div className="space-y-8">
                {allPreview && (
                  <section>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 px-1">
                      Library
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                      <CollectionPreviewCard
                        key={allPreview.id}
                        preview={allPreview}
                        onOpen={handleOpenCollection}
                      />
                    </div>
                  </section>
                )}

                {variantCollections.length > 0 && (
                  <section>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 px-1">
                      Variant collections ({variantCollections.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                      {variantCollections.map((preview) => (
                        <CollectionPreviewCard
                          key={preview.id}
                          preview={preview}
                          onOpen={handleOpenCollection}
                          isOnDiscover={isPublished(preview.id)}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {standalonePreview && standalonePreview.avatars.length > 0 && (
                  <section>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 px-1">
                      Standalone
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                      <CollectionPreviewCard
                        key={standalonePreview.id}
                        preview={standalonePreview}
                        onOpen={handleOpenCollection}
                      />
                    </div>
                  </section>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            {collectionSyncError && (
              <div className="mb-3 text-xs text-amber-400/90 border border-amber-500/20 bg-amber-950/20 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <p>
                  Could not refresh from the server — showing local copies. {collectionSyncError}
                </p>
                <Button
                  variant="secondary"
                  onClick={retryCollectionSync}
                  className="text-xs px-3 py-1 shrink-0"
                >
                  Retry sync
                </Button>
              </div>
            )}
            {collectionLoading && (
              <p className="mb-3 text-xs text-slate-500 font-mono animate-pulse">
                Syncing collection from cloud…
              </p>
            )}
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
            avatarById={effectiveAvatarById}
            onClose={handleClearSelection}
            onDelete={handleBatchDelete}
            onDownload={handleBatchDownload}
            onViewDetails={(id) => {
              if (!selectedIds.includes(id)) onSelect(id);
              setIsDetailsOpen(true);
            }}
            onShareToFeed={onShareToFeed}
            onPublishCollection={
              canPublishCollection ? () => void handlePublishCollection() : undefined
            }
            onViewCollectionBase={(baseId) => {
              onSelect(baseId);
              setSelectedIds([baseId]);
            }}
            onAddVariantsInForge={
              onAddVariantsInForge && isVariantCollection && variantForgeBaseId
                ? () => onAddVariantsInForge(variantForgeBaseId)
                : undefined
            }
            collectionRootId={isVariantCollection ? activeCollectionId : undefined}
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
