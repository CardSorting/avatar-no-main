/**
 * [LAYER: DOMAIN]
 *
 * Public showcase collections (multi-avatar trees published to Discover).
 */

import { Avatar } from '../models/Avatar';
import {
  getAvatarsInCollection,
  normalizeAvatarLineage,
  resolveCollectionRootId,
  sortCollectionMembersBaseFirst,
  truncateCollectionLabel,
} from './CollectionLineage';

export const MIN_PUBLIC_COLLECTION_MEMBERS = 2;
export const MAX_PUBLIC_COLLECTION_MEMBERS = 24;

/** Pre-rendered at build time (`output: export`) and used for demo seeds. */
export const PUBLIC_COLLECTION_SEED_ROOT_IDS = [
  'seed-avatar-neon-pilot',
  'seed-avatar-vinyl-mechanic',
] as const;

export type PublicCollectionSortMode = 'newest' | 'popular';

export type PublicCollectionMemberRole = 'base' | 'variant';

export type PublicCollectionMember = {
  id: string;
  imageUrl: string;
  prompt: string;
  createdAt: number;
  role: PublicCollectionMemberRole;
  parentId?: string;
  gachaTier?: 'ur' | 'ssr' | 'sr' | 'r';
};

export type PublicCollection = {
  id: string;
  rootId: string;
  studioCollectionId?: string;
  creatorId: string;
  creatorName: string;
  creatorAvatar: string;
  creatorTier: string;
  title: string;
  subtitle: string;
  coverImageUrl: string;
  members: PublicCollectionMember[];
  memberCount: number;
  variantCount: number;
  tags: string[];
  likesCount: number;
  likedBy?: string[];
  hasLiked?: boolean;
  createdAt: number;
  updatedAt: number;
};

/** Canonical share URL (`output: export` + optional legacy path support). */
export function getPublicCollectionPath(rootId: string): string {
  return `/discovery/collection?id=${encodeURIComponent(rootId)}`;
}

/** Legacy path segment URL; still supported via SSG seeds + hosting rewrites. */
export function getPublicCollectionLegacyPath(rootId: string): string {
  return `/discovery/collections/${encodeURIComponent(rootId)}`;
}

const LEGACY_COLLECTION_PATH = /^\/discovery\/collections\/([^/]+)\/?$/;

export function parsePublicCollectionIdFromPath(pathname: string): string | null {
  const match = LEGACY_COLLECTION_PATH.exec(pathname);
  return match ? decodeURIComponent(match[1]) : null;
}

export function resolvePublicCollectionId(
  queryId: string | null | undefined,
  pathname: string
): string {
  const fromQuery = queryId?.trim() ?? '';
  if (fromQuery) return fromQuery;
  return parsePublicCollectionIdFromPath(pathname) ?? '';
}

export function formatPublicCollectionSubtitle(memberCount: number, variantCount: number): string {
  return `${memberCount} avatars · ${variantCount} style variant${variantCount === 1 ? '' : 's'}`;
}

/** Drop client-only fields before persisting to Firestore. */
export function toFirestorePublicCollection(collection: PublicCollection): Omit<
  PublicCollection,
  'hasLiked'
> {
  const { hasLiked: _ignored, ...payload } = collection;
  return payload;
}

export function sortPublicCollections(
  items: PublicCollection[],
  mode: PublicCollectionSortMode
): PublicCollection[] {
  const sorted = [...items];
  if (mode === 'popular') {
    return sorted.sort((a, b) => {
      if (b.likesCount !== a.likesCount) return b.likesCount - a.likesCount;
      return b.updatedAt - a.updatedAt;
    });
  }
  return sorted.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function filterPublicCollectionsByQuery(
  items: PublicCollection[],
  query: string
): PublicCollection[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return items;

  return items.filter((item) => {
    const haystack = [
      item.title,
      item.subtitle,
      item.creatorName,
      ...item.tags,
      ...item.members.map((member) => member.prompt),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });
}

export function isPublicCollectionPublishable(memberCount: number): boolean {
  return memberCount >= MIN_PUBLIC_COLLECTION_MEMBERS && memberCount <= MAX_PUBLIC_COLLECTION_MEMBERS;
}

export function buildPublicCollectionFromAvatars(
  rootId: string,
  avatars: Avatar[],
  meta: {
    creatorId: string;
    creatorName: string;
    creatorAvatar: string;
    creatorTier: string;
    tags?: string[];
  }
): PublicCollection | null {
  const normalized = normalizeAvatarLineage(avatars);
  const members = sortCollectionMembersBaseFirst(
    getAvatarsInCollection(normalized, rootId),
    rootId
  );
  if (!isPublicCollectionPublishable(members.length)) return null;

  const root =
    members.find((avatar) => avatar.id === rootId) ??
    members.find((avatar) => !avatar.parentId) ??
    members[0];
  if (!root) return null;

  const publicMembers: PublicCollectionMember[] = members.map((avatar) => ({
    id: avatar.id,
    imageUrl: avatar.imageData,
    prompt: truncateCollectionLabel(avatar.prompt, 200),
    createdAt: avatar.createdAt,
    role: avatar.id === root.id ? 'base' : 'variant',
    ...(avatar.parentId ? { parentId: avatar.parentId } : {}),
    ...(avatar.gachaTier ? { gachaTier: avatar.gachaTier } : {}),
  }));

  const variantCount = Math.max(0, members.length - 1);
  const studioCollectionId =
    root.collectionId ?? members.find((m) => m.collectionId)?.collectionId;

  const now = Date.now();

  return {
    id: rootId,
    rootId,
    ...(studioCollectionId ? { studioCollectionId } : {}),
    creatorId: meta.creatorId,
    creatorName: meta.creatorName,
    creatorAvatar: meta.creatorAvatar,
    creatorTier: meta.creatorTier,
    title: truncateCollectionLabel(root.prompt),
    subtitle: formatPublicCollectionSubtitle(members.length, variantCount),
    coverImageUrl: root.imageData,
    members: publicMembers,
    memberCount: members.length,
    variantCount,
    tags: meta.tags ?? ['variant_collection', 'avatar_studio'],
    likesCount: 1,
    likedBy: [meta.creatorId],
    hasLiked: true,
    createdAt: root.createdAt,
    updatedAt: now,
  };
}

export function previewPublicCollectionsFromAvatars(
  avatars: Avatar[],
  minMembers = 2
): PublicCollection[] {
  const normalized = normalizeAvatarLineage(avatars);
  const avatarById = new Map(normalized.map((avatar) => [avatar.id, avatar]));
  const roots = new Set<string>();

  for (const avatar of normalized) {
    roots.add(resolveCollectionRootId(avatar, avatarById));
  }

  const previews: PublicCollection[] = [];

  for (const rootId of roots) {
    const members = getAvatarsInCollection(normalized, rootId);
    if (members.length < minMembers) continue;

    const built = buildPublicCollectionFromAvatars(rootId, normalized, {
      creatorId: 'preview',
      creatorName: '@studio',
      creatorAvatar:
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop',
      creatorTier: 'CREATOR',
      tags: ['preview'],
    });
    if (built) previews.push(built);
  }

  return previews.sort((a, b) => b.updatedAt - a.updatedAt);
}
