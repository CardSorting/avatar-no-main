import React, { useState, useEffect, useMemo, useCallback, useRef, useDeferredValue } from 'react';
import { Avatar } from '../../types';
import { Button } from '../Button';
import { AvatarDetailsModal } from '../AvatarDetailsModal';
import { Pagination } from '../Pagination';
import { GalleryGrid } from '../GalleryGrid';
import { InspectorPanel } from '../InspectorPanel';

interface CollectionStepProps {
  avatars: Avatar[];
  selectedAvatarId: string | null;
  onSelect: (id: string) => void;
  onDeleteAll: () => void;
  onDeleteAvatar?: (id: string) => void; // Keeping singular for backward compat logic if needed
  onShareToFeed?: (avatar: Avatar) => void;
  onUpdateAvatar?: (updated: Avatar) => void;
}

const DEFAULT_ITEMS_PER_PAGE = 12;
const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;
type SortMode = 'newest' | 'oldest' | 'category';

const CATEGORY_FILTERS = [
  { id: 'all', label: 'All Items', icon: 'All' },
  { id: 'Favorites', label: 'Favorites', icon: 'Fav' },
  { id: 'Remixes', label: 'Remixes', icon: 'Mix' },
  { id: 'Showcase', label: 'Showcase', icon: 'Show' },
  { id: 'Challenge Builds', label: 'Challenge Builds', icon: 'Brief' },
  { id: 'Drafts', label: 'Drafts', icon: 'Draft' },
] as const;

export const CollectionStep: React.FC<CollectionStepProps> = ({ 
  avatars, 
  selectedAvatarId, 
  onSelect, 
  onDeleteAll,
  onDeleteAvatar,
  onShareToFeed,
  onUpdateAvatar
}) => {
  // State
  const [currentPage, setCurrentPage] = useState(1);
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [itemsPerPage, setItemsPerPage] = useState(DEFAULT_ITEMS_PER_PAGE);
  const downloadQueueRef = useRef<string[]>([]);
  const downloadTimerRef = useRef<number | null>(null);
  const deferredSearchQuery = useDeferredValue(searchQuery);

  const avatarById = useMemo(() => {
    return new Map(avatars.map((avatar) => [avatar.id, avatar]));
  }, [avatars]);
  const avatarByIdRef = useRef(avatarById);

  useEffect(() => {
    avatarByIdRef.current = avatarById;
  }, [avatarById]);

  // Reset page when switching category filter
  useEffect(() => {
    setCurrentPage(1);
  }, [filterCategory, deferredSearchQuery, sortMode, itemsPerPage]);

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

  // Sync prop selection with internal batch selection
  useEffect(() => {
    if (selectedAvatarId && !isMultiSelectMode) {
        setSelectedIds([selectedAvatarId]);
    } else if (!selectedAvatarId && !isMultiSelectMode) {
        setSelectedIds([]);
    }
  }, [selectedAvatarId, isMultiSelectMode]);

  // Derived State: Filtering
  const filteredAvatars = useMemo(() => {
    const normalizedSearch = deferredSearchQuery.trim().toLowerCase();
    const filtered = avatars.filter(a => {
      const cat = a.category || 'Drafts';
      const matchesCategory =
        filterCategory === 'all' || cat.toLowerCase() === filterCategory.toLowerCase();
      const matchesSearch =
        !normalizedSearch ||
        a.prompt.toLowerCase().includes(normalizedSearch) ||
        cat.toLowerCase().includes(normalizedSearch);

      return matchesCategory && matchesSearch;
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'oldest') return a.createdAt - b.createdAt;
      if (sortMode === 'category') {
        const categoryCompare = (a.category || 'Drafts').localeCompare(b.category || 'Drafts');
        return categoryCompare || b.createdAt - a.createdAt;
      }
      return b.createdAt - a.createdAt;
    });
  }, [avatars, deferredSearchQuery, filterCategory, sortMode]);

  // Derived State: Pagination
  const totalPages = Math.ceil(filteredAvatars.length / itemsPerPage);
  const paginatedAvatars = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredAvatars.slice(start, start + itemsPerPage);
  }, [filteredAvatars, currentPage, itemsPerPage]);
  const visibleAvatarIds = useMemo(() => paginatedAvatars.map((avatar) => avatar.id), [paginatedAvatars]);
  const hasActiveFilters = filterCategory !== 'all' || searchQuery.trim().length > 0;

  const resultStart = filteredAvatars.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const resultEnd = Math.min(currentPage * itemsPerPage, filteredAvatars.length);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(1, totalPages)));
  }, [totalPages]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set('all', avatars.length);

    for (const avatar of avatars) {
      const category = avatar.category || 'Drafts';
      counts.set(category, (counts.get(category) || 0) + 1);
    }

    return counts;
  }, [avatars]);

  // Handlers
  const handleToggleSelect = useCallback((id: string) => {
    if (isMultiSelectMode) {
        setSelectedIds(prev => {
            const nextSelected = new Set(prev);
            if (nextSelected.has(id)) {
                nextSelected.delete(id);
                const updated = Array.from(nextSelected);
                // If we deselect the last item, switch parent context too
                if (updated.length === 0) onSelect(''); 
                return updated;
            } else {
                nextSelected.add(id);
                return Array.from(nextSelected);
            }
        });
    } else {
        // Single select mode: simply notify parent
        onSelect(id);
    }
  }, [isMultiSelectMode, onSelect]);

  const handleModeToggle = useCallback(() => {
    const newMode = !isMultiSelectMode;
    setIsMultiSelectMode(newMode);
    // If turning on, keep current selection. If turning off, keep only the first selection
    if (!newMode && selectedIds.length > 0) {
        onSelect(selectedIds[0]);
    }
  }, [isMultiSelectMode, onSelect, selectedIds]);

  const handleClearFilters = useCallback(() => {
    setSearchQuery('');
    setFilterCategory('all');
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
      // If we are deleting everything, use the optimized deleteAll
      if (ids.length === avatars.length) {
          onDeleteAll();
          setSelectedIds([]);
          return;
      }
      
      // Otherwise delete individually (or we could add a bulk delete action to reducer later)
      if (onDeleteAvatar) {
        ids.forEach(id => onDeleteAvatar(id));
      }
      setSelectedIds([]);
      onSelect(''); // Clear parent selection
  }, [avatars.length, onDeleteAll, onDeleteAvatar, onSelect]);

  const handleUpdateCategory = useCallback((ids: string[], category: string) => {
    ids.forEach(id => {
      const avatar = avatarByIdRef.current.get(id);
      if (!avatar) return;

      onUpdateAvatar?.({
        ...avatar,
        category: category
      });
    });
  }, [onUpdateAvatar]);

  const activeAvatarForModal = selectedIds.length === 1 ? avatarById.get(selectedIds[0]) || null : null;

  return (
    <div className="flex flex-col-reverse lg:flex-row gap-8 items-start animate-fade-in pb-12 w-full">
      
      {/* LEFT COLUMN: Library Grid */}
      <div className="flex-1 w-full flex flex-col">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 mb-6 bg-slate-900/50 p-3 rounded-xl border border-slate-800/50">
          <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 pl-2">
             <h2 className="text-lg font-bold text-white tracking-tight">Library</h2>
             <span className="text-xs font-mono text-slate-500">{avatars.length} Items</span>
          </div>
          
          <div className="flex items-center gap-2">
             {hasActiveFilters && (
               <Button
                  variant="ghost"
                  onClick={handleClearFilters}
                  className="text-xs px-3 py-1.5"
               >
                  Clear Filters
               </Button>
             )}
             <Button 
                variant={isMultiSelectMode ? 'primary' : 'secondary'} 
                onClick={handleModeToggle}
                className="text-xs px-3 py-1.5"
             >
                {isMultiSelectMode ? 'Done Selecting' : 'Select Multiple'}
             </Button>
          </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_160px_130px] gap-2">
            <label className="relative block">
              <span className="sr-only">Search library</span>
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search prompts or categories"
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

            <label>
              <span className="sr-only">Sort library</span>
              <select
                value={sortMode}
                onChange={(event) => setSortMode(event.target.value as SortMode)}
                className="h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-200 outline-none focus:border-[#00e59b] focus:ring-2 focus:ring-[#00e59b]/20"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="category">Category</option>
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
                  <option key={size} value={size}>{size} / page</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Category Filters Pills Box */}
        <div className="flex flex-wrap gap-2 mb-6">
          {CATEGORY_FILTERS.map(cat => {
            const isActive = filterCategory === cat.id;
            const count = categoryCounts.get(cat.id) || 0;
            const activeStyle = isActive 
              ? 'bg-[#05cc47] border-[#00e59b] text-slate-950 shadow-md shadow-emerald-950/30 font-semibold' 
              : 'bg-slate-900/45 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-900 border-slate-800';
            return (
              <button
                key={cat.id}
                onClick={() => setFilterCategory(cat.id)}
                className={`flex items-center gap-2 px-3  py-1.5 rounded-xl border text-xs tracking-wide transition duration-150 cursor-pointer ${activeStyle}`}
              >
                <span className="text-[9px] font-mono uppercase">{cat.icon}</span>
                <span>{cat.label}</span>
                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${isActive ? 'bg-[#00e59b]/25 text-[#00e59b]' : 'bg-slate-950/60 text-slate-500'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Grid */}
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
        {avatars.length > 0 && filteredAvatars.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center border-2 border-dashed border-slate-800 rounded-3xl bg-slate-900/50">
            <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mb-4 shadow-xl">
              <span className="text-3xl grayscale opacity-40">?</span>
            </div>
            <h3 className="text-lg font-bold text-slate-300 mb-2">No Matching Avatars</h3>
            <p className="text-slate-500 text-sm max-w-xs mx-auto mb-4">Try a different search or category.</p>
            <Button variant="secondary" onClick={handleClearFilters} className="text-xs px-3 py-1.5">
              Clear Filters
            </Button>
          </div>
        ) : (
          <GalleryGrid 
            avatars={paginatedAvatars}
            selectedIds={selectedIds}
            isMultiSelectMode={isMultiSelectMode}
            onToggleSelect={handleToggleSelect}
          />
        )}

        {/* Pagination */}
        <Pagination 
            currentPage={currentPage} 
            totalPages={totalPages} 
            onPageChange={setCurrentPage} 
        />
      </div>

      {/* RIGHT COLUMN: Inspector Panel (Sticky) */}
      <div className="w-full lg:w-[380px] lg:sticky lg:top-8 shrink-0 flex flex-col gap-4">
         <InspectorPanel 
            selectedIds={selectedIds}
            avatarById={avatarById}
            onClose={handleClearSelection}
            onDelete={handleBatchDelete}
            onDownload={handleBatchDownload}
            onViewDetails={(id) => {
                // Ensure selection matches specific item clicked in inspector before opening
                if (!selectedIds.includes(id)) onSelect(id);
                setIsDetailsOpen(true);
            }}
            onShareToFeed={onShareToFeed}
            onUpdateCategory={handleUpdateCategory}
         />
      </div>

      <AvatarDetailsModal 
        isOpen={isDetailsOpen} 
        onClose={() => setIsDetailsOpen(false)} 
        avatar={activeAvatarForModal} 
      />
    </div>
  );
};
