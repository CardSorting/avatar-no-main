'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getPublicCollectionPath } from '../src/ui/publicCollections';
import './PublicCollection.css';
import './PublicCollectionGacha.css';
import { PublicCollectionGachaBanner } from './PublicCollectionGachaBanner';
import { PublicCollectionBreadcrumb } from './PublicCollectionBreadcrumb';
import { PublicCollectionLocalNav } from './PublicCollectionLocalNav';
import { PublicCollectionGalleryHeader } from './PublicCollectionGalleryHeader';
import { PublicCollectionDetailsSection } from './PublicCollectionDetailsSection';
import { PublicCollectionFloorMeta } from './PublicCollectionFloorMeta';
import { PublicCollectionFloorPagination } from './PublicCollectionFloorPagination';
import { PublicCollectionPageFooter } from './PublicCollectionPageFooter';
import { PublicCollectionProfileHero } from './PublicCollectionProfileHero';
import { PublicCollectionProfileSkeleton } from './PublicCollectionProfileSkeleton';
import { PublicCollectionTopNav } from './PublicCollectionTopNav';
import { PublicCollectionFloorSkeleton } from './PublicCollectionFloorSkeleton';
import { PublicCollectionFloorTile } from './PublicCollectionFloorTile';
import {
  PublicCollectionFloorToolbar,
  type FloorDensity,
  type FloorItemFilter,
  type FloorSortMode,
} from './PublicCollectionFloorToolbar';
import { PublicCollectionItemModal } from './PublicCollectionItemModal';
import { avatarStorage } from '../services/storageService';
import type { PublicCollection, PublicCollectionMember } from '../src/ui/publicCollections';
import { auth } from '../src/infrastructure/firebase';

const PAGE_SIZE = 48;
const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?q=80&w=150&h=150&fit=crop';

function itemDisplayName(collectionTitle: string, member: PublicCollectionMember, index: number) {
  if (member.role === 'base') return collectionTitle;
  return `${collectionTitle} #${index + 1}`;
}

function sortMembers(
  members: PublicCollectionMember[],
  mode: FloorSortMode,
  indexById: Map<string, number>
): PublicCollectionMember[] {
  const sorted = [...members];
  if (mode === 'newest') {
    return sorted.sort((a, b) => b.createdAt - a.createdAt);
  }
  if (mode === 'oldest') {
    return sorted.sort((a, b) => a.createdAt - b.createdAt);
  }
  return sorted.sort((a, b) => {
    const aBase = a.role === 'base' ? 0 : 1;
    const bBase = b.role === 'base' ? 0 : 1;
    if (aBase !== bBase) return aBase - bBase;
    return (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0);
  });
}

function filterByRole(members: PublicCollectionMember[], filter: FloorItemFilter) {
  if (filter === 'base') return members.filter((m) => m.role === 'base');
  if (filter === 'variant') return members.filter((m) => m.role === 'variant');
  return members;
}

interface PublicCollectionDetailPageProps {
  collectionId: string;
}

export const PublicCollectionDetailPage: React.FC<PublicCollectionDetailPageProps> = ({
  collectionId,
}) => {
  const router = useRouter();
  const [collection, setCollection] = useState<PublicCollection | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [focusedMember, setFocusedMember] = useState<PublicCollectionMember | null>(null);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [copyState, setCopyState] = useState<'idle' | 'copied'>('idle');
  const [itemSearch, setItemSearch] = useState('');
  const [sortMode, setSortMode] = useState<FloorSortMode>('default');
  const [density, setDensity] = useState<FloorDensity>('comfortable');
  const [itemFilter, setItemFilter] = useState<FloorItemFilter>('all');

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const decodedId = decodeURIComponent(collectionId);
        const data = await avatarStorage.getPublicCollectionById(decodedId);
        if (cancelled) return;
        setCollection(data);
      } catch (error) {
        console.error('Failed to load public collection:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [collectionId]);

  const members = collection?.members ?? [];
  const memberIndexById = useMemo(
    () => new Map(members.map((member, index) => [member.id, index])),
    [members]
  );

  const filteredMembers = useMemo(() => {
    const title = collection?.title ?? '';
    let list = filterByRole(members, itemFilter);
    list = sortMembers(list, sortMode, memberIndexById);
    const needle = itemSearch.trim().toLowerCase();
    if (!needle) return list;

    return list.filter((member) => {
      const index = memberIndexById.get(member.id) ?? 0;
      const name = itemDisplayName(title, member, index).toLowerCase();
      return name.includes(needle) || member.prompt.toLowerCase().includes(needle);
    });
  }, [collection?.title, itemFilter, itemSearch, memberIndexById, members, sortMode]);

  useEffect(() => {
    setCurrentPage(1);
  }, [itemSearch, sortMode, itemFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const paginatedMembers = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredMembers.slice(start, start + PAGE_SIZE);
  }, [currentPage, filteredMembers]);

  const variantCount = useMemo(
    () => members.filter((m) => m.role === 'variant').length,
    [members]
  );

  const gridClass =
    density === 'compact' ? 'collection-grid collection-grid--compact' : 'collection-grid';

  const openMember = useCallback(
    (member: PublicCollectionMember) => {
      setFocusedMember(member);
      setFocusedIndex(memberIndexById.get(member.id) ?? 0);
    },
    [memberIndexById]
  );

  const focusedListIndex = useMemo(() => {
    if (!focusedMember) return -1;
    return filteredMembers.findIndex((m) => m.id === focusedMember.id);
  }, [focusedMember, filteredMembers]);

  const navigateFocused = useCallback(
    (delta: number) => {
      const pos = focusedListIndex;
      if (pos < 0) return;
      const next = filteredMembers[pos + delta];
      if (!next) return;
      openMember(next);
    },
    [filteredMembers, focusedListIndex, openMember]
  );

  const toggleLike = useCallback(async () => {
    if (!collection) return;
    const user = auth.currentUser;
    if (!user || user.isAnonymous) {
      router.push('/onboarding/free/overview');
      return;
    }

    const toggled = !collection.hasLiked;
    const previous = collection;
    setCollection({
      ...collection,
      hasLiked: toggled,
      likesCount: toggled ? collection.likesCount + 1 : Math.max(0, collection.likesCount - 1),
    });

    try {
      await avatarStorage.likePublicCollection(collection.id, user.uid, toggled);
    } catch (error) {
      console.error('Failed to like public collection:', error);
      setCollection(previous);
    }
  }, [collection, router]);

  const handleCopyPublicLink = useCallback(async () => {
    if (!collection || typeof window === 'undefined') return;
    const url = `${window.location.origin}${getPublicCollectionPath(collection.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopyState('copied');
      window.setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      window.prompt('Copy link:', url);
    }
  }, [collection]);

  const aboutText = collection
    ? `${collection.subtitle}. A variant avatar set with one base portrait and linked style edits, published from galx.ai Collections.`
    : '';

  return (
    <div className="collection-page">
      <PublicCollectionTopNav active="discover" />

      {loading ? (
        <>
          <PublicCollectionProfileSkeleton />
          <main className="collection-main collection-container">
            <PublicCollectionFloorSkeleton count={12} compact />
          </main>
        </>
      ) : !collection ? (
        <main className="collection-empty">
          <h1 className="collection-empty__title">Collection not found</h1>
          <p className="collection-empty__text">This collection may have been removed.</p>
          <Link href="/discovery" className="collection-empty__link">
            Browse Discover
          </Link>
        </main>
      ) : (
        <>
          <div className="collection-container collection-page-head">
            <PublicCollectionBreadcrumb collectionTitle={collection.title} />
            <PublicCollectionLocalNav active="about" />
          </div>

          <PublicCollectionProfileHero
            title={collection.title}
            subtitle={collection.subtitle}
            coverImageUrl={collection.coverImageUrl}
            creatorName={collection.creatorName}
            creatorAvatar={collection.creatorAvatar || DEFAULT_AVATAR}
            previewMembers={collection.members}
            stats={[
              { label: 'Characters', value: String(collection.memberCount) },
              { label: 'Variants', value: String(variantCount) },
              { label: 'Saved', value: String(collection.likesCount) },
            ]}
            hasLiked={collection.hasLiked}
            shareLabel={copyState === 'copied' ? 'Copied' : 'Share'}
            onFavorite={() => void toggleLike()}
            onShare={() => void handleCopyPublicLink()}
          />

          <main className="collection-main collection-container">
            <div id="collection-about">
              <PublicCollectionDetailsSection
                title={collection.title}
                description={aboutText}
                tags={collection.tags}
              />
            </div>

            <hr className="collection-rule" />

            <div className="collection-sticky-subnav">
              <PublicCollectionLocalNav active="characters" />
            </div>

            <section className="collection-gallery" id="collection-characters">
              <PublicCollectionGachaBanner
                title={collection.title}
                memberCount={collection.memberCount}
              />

              <PublicCollectionGalleryHeader
                total={filteredMembers.length}
                showing={paginatedMembers.length}
              />

              <PublicCollectionFloorToolbar
                itemCount={filteredMembers.length}
                search={itemSearch}
                onSearchChange={setItemSearch}
                sort={sortMode}
                onSortChange={setSortMode}
                density={density}
                onDensityChange={setDensity}
                itemFilter={itemFilter}
                onItemFilterChange={setItemFilter}
              />

              {filteredMembers.length > 0 && (
                <PublicCollectionFloorMeta
                  showing={paginatedMembers.length}
                  total={filteredMembers.length}
                  page={currentPage}
                  totalPages={totalPages}
                />
              )}
              {filteredMembers.length === 0 ? (
                <p className="collection-gallery__empty">No characters match your search or filter.</p>
              ) : (
                <div className={gridClass}>
                  {paginatedMembers.map((member) => {
                    const globalIndex = memberIndexById.get(member.id) ?? 0;
                    return (
                      <PublicCollectionFloorTile
                        key={member.id}
                        member={member}
                        index={globalIndex}
                        displayName={itemDisplayName(collection.title, member, globalIndex)}
                        memberCount={collection.memberCount}
                        variantCount={variantCount}
                        allMembers={members}
                        onSelect={openMember}
                      />
                    );
                  })}
                </div>
              )}

              <PublicCollectionFloorPagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
              />
            </section>
          </main>
        </>
      )}

      {collection && focusedMember && (
        <PublicCollectionItemModal
          member={focusedMember}
          index={focusedIndex}
          collectionTitle={collection.title}
          members={members}
          memberCount={collection.memberCount}
          variantCount={variantCount}
          likesCount={collection.likesCount}
          hasLiked={collection.hasLiked}
          shareLabel={copyState === 'copied' ? 'Link copied' : 'Share with friends'}
          itemPosition={focusedListIndex >= 0 ? focusedListIndex + 1 : undefined}
          itemTotal={filteredMembers.length}
          onClose={() => setFocusedMember(null)}
          onToggleFavorite={() => void toggleLike()}
          onShare={() => void handleCopyPublicLink()}
          onPrevious={
            focusedListIndex > 0 ? () => navigateFocused(-1) : undefined
          }
          onNext={
            focusedListIndex >= 0 && focusedListIndex < filteredMembers.length - 1
              ? () => navigateFocused(1)
              : undefined
          }
        />
      )}

      <PublicCollectionPageFooter />
    </div>
  );
};
