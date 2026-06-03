/**
 * [LAYER: DOMAIN]
 *
 * Pure rules for parent-anchored avatar collections (batch base + style variants).
 */

import { Avatar } from '../models/Avatar';

export const ALL_COLLECTION_ID = 'all';
export const STANDALONE_COLLECTION_ID = '__standalone__';

const sortNewest = (list: Avatar[]): Avatar[] =>
  [...list].sort((a, b) => b.createdAt - a.createdAt);

export function truncateCollectionLabel(prompt: string, max = 72): string {
  const trimmed = prompt.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

/** Strip self-references and align collectionId across parent/variant trees. */
export function normalizeAvatarLineage(avatars: Avatar[]): Avatar[] {
  if (avatars.length === 0) return [];

  const byId = new Map<string, Avatar>(
    avatars.map((avatar) => {
      const parentId = avatar.parentId === avatar.id ? undefined : avatar.parentId;
      return [
        avatar.id,
        {
          ...avatar,
          ...(parentId ? { parentId } : {}),
        },
      ];
    })
  );

  // Inherit collectionId from known parents onto variants.
  for (const avatar of byId.values()) {
    if (!avatar.parentId) continue;
    const parent = byId.get(avatar.parentId);
    if (!parent) continue;

    if (avatar.collectionId && !parent.collectionId) {
      byId.set(parent.id, { ...parent, collectionId: avatar.collectionId });
      continue;
    }

    if (!avatar.collectionId && parent.collectionId) {
      byId.set(avatar.id, { ...avatar, collectionId: parent.collectionId });
    }
  }

  // Backfill collectionId onto siblings that share a parent but were saved before the base.
  for (const avatar of [...byId.values()]) {
    if (!avatar.collectionId || !avatar.parentId) continue;
    const parent = byId.get(avatar.parentId);
    if (parent?.collectionId) continue;
    if (parent) {
      byId.set(parent.id, { ...parent, collectionId: avatar.collectionId });
    }
  }

  return sortNewest([...byId.values()]);
}

export function findCollectionBase(
  avatar: Avatar,
  avatarById: Map<string, Avatar>
): Avatar | null {
  if (avatar.collectionId) {
    const peers = [...avatarById.values()].filter(
      (peer) => peer.collectionId === avatar.collectionId
    );
    const explicitBase = peers.find((peer) => !peer.parentId);
    if (explicitBase) return explicitBase;
    if (peers.length > 0) {
      return peers.reduce((oldest, peer) =>
        peer.createdAt < oldest.createdAt ? peer : oldest
      );
    }
  }

  let current = avatar;
  const visited = new Set<string>();

  while (current.parentId) {
    if (visited.has(current.id)) return current;
    visited.add(current.id);

    const parent = avatarById.get(current.parentId);
    if (!parent) return null;
    current = parent;
  }

  return current;
}

export function resolveCollectionRootId(
  avatar: Avatar,
  avatarById: Map<string, Avatar>
): string {
  const base = findCollectionBase(avatar, avatarById);
  if (base) return base.id;

  if (avatar.parentId) return avatar.parentId;
  return avatar.id;
}

export function getAvatarsInCollection(
  avatars: Avatar[],
  collectionRootId: string
): Avatar[] {
  if (collectionRootId === ALL_COLLECTION_ID) return sortNewest(avatars);

  const normalized = normalizeAvatarLineage(avatars);
  const avatarById = new Map(normalized.map((avatar) => [avatar.id, avatar]));

  if (collectionRootId === STANDALONE_COLLECTION_ID) {
    return sortNewest(
      normalized.filter((avatar) => {
        const members = normalized.filter(
          (peer) => resolveCollectionRootId(peer, avatarById) === avatar.id
        );
        return members.length === 1 && avatar.id === resolveCollectionRootId(avatar, avatarById);
      })
    );
  }

  return sortNewest(
    normalized.filter(
      (avatar) => resolveCollectionRootId(avatar, avatarById) === collectionRootId
    )
  );
}

export function getCollectionMemberCount(
  avatars: Avatar[],
  collectionRootId: string
): number {
  return getAvatarsInCollection(avatars, collectionRootId).length;
}

export function isCollectionBase(avatar: Avatar, avatarById: Map<string, Avatar>): boolean {
  return resolveCollectionRootId(avatar, avatarById) === avatar.id;
}

/** Deleting a base removes the full variant tree; deleting a variant removes only itself. */
export function getAvatarDeletionIds(avatars: Avatar[], targetId: string): string[] {
  const normalized = normalizeAvatarLineage(avatars);
  const avatarById = new Map(normalized.map((avatar) => [avatar.id, avatar]));
  const target = avatarById.get(targetId);
  if (!target) return [targetId];

  const rootId = resolveCollectionRootId(target, avatarById);
  const members = getAvatarsInCollection(normalized, rootId);

  if (targetId === rootId && members.length > 1) {
    return members.map((member) => member.id);
  }

  return [targetId];
}

export function validateAvatarLineage(
  avatar: Avatar,
  avatarById: Map<string, Avatar>
): string[] {
  const errors: string[] = [];

  if (avatar.parentId === avatar.id) {
    errors.push('Avatar cannot reference itself as parent.');
  }

  if (avatar.parentId && avatar.parentId === avatar.id) {
    errors.push('Invalid parent reference.');
  }

  return errors;
}

export type CollectionPreviewData = {
  id: string;
  label: string;
  subtitle: string;
  rootAvatar: Avatar | null;
  avatars: Avatar[];
  updatedAt: number | null;
  variantCount: number;
  isMultiVariant: boolean;
};

export function buildCollectionPreviews(avatars: Avatar[]): CollectionPreviewData[] {
  const normalized = normalizeAvatarLineage(avatars);
  if (normalized.length === 0) return [];

  const avatarById = new Map(normalized.map((avatar) => [avatar.id, avatar]));
  const groups = new Map<string, Avatar[]>();

  for (const avatar of normalized) {
    const rootId = resolveCollectionRootId(avatar, avatarById);
    const bucket = groups.get(rootId) ?? [];
    bucket.push(avatar);
    groups.set(rootId, bucket);
  }

  const allSorted = sortNewest(normalized);
  const previews: CollectionPreviewData[] = [
    {
      id: ALL_COLLECTION_ID,
      label: 'All Avatars',
      subtitle: `${allSorted.length} saved avatar${allSorted.length === 1 ? '' : 's'}`,
      rootAvatar: null,
      avatars: allSorted,
      updatedAt: allSorted[0]?.createdAt ?? null,
      variantCount: allSorted.length,
      isMultiVariant: allSorted.length > 1,
    },
  ];

  const singleBuckets: Avatar[] = [];

  for (const [rootId, bucket] of groups) {
    const sorted = sortNewest(bucket);
    const root =
      avatarById.get(rootId) ?? sorted.find((avatar) => !avatar.parentId) ?? sorted[0];
    const variantCount = sorted.length;
    const childCount = variantCount - 1;

    if (variantCount === 1) {
      singleBuckets.push(sorted[0]);
      continue;
    }

    previews.push({
      id: rootId,
      label: truncateCollectionLabel(root.prompt),
      subtitle: `${variantCount} avatars · ${childCount} style variant${childCount === 1 ? '' : 's'}`,
      rootAvatar: root,
      avatars: sorted,
      updatedAt: sorted[0]?.createdAt ?? null,
      variantCount,
      isMultiVariant: true,
    });
  }

  if (singleBuckets.length > 0) {
    const sortedSingles = sortNewest(singleBuckets);
    previews.push({
      id: STANDALONE_COLLECTION_ID,
      label: 'Standalone avatars',
      subtitle: `${sortedSingles.length} avatar${sortedSingles.length === 1 ? '' : 's'} without variants`,
      rootAvatar: null,
      avatars: sortedSingles,
      updatedAt: sortedSingles[0]?.createdAt ?? null,
      variantCount: sortedSingles.length,
      isMultiVariant: false,
    });
  }

  const collectionCards = previews
    .slice(1)
    .sort((a, b) => {
      if (a.id === STANDALONE_COLLECTION_ID) return 1;
      if (b.id === STANDALONE_COLLECTION_ID) return -1;
      const variantDelta = b.variantCount - a.variantCount;
      if (variantDelta !== 0) return variantDelta;
      return (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
    });

  return [previews[0], ...collectionCards];
}

export function collectionMatchesSearch(
  preview: CollectionPreviewData,
  normalizedSearch: string
): boolean {
  if (!normalizedSearch) return true;
  if (preview.label.toLowerCase().includes(normalizedSearch)) return true;
  if (preview.subtitle.toLowerCase().includes(normalizedSearch)) return true;
  return preview.avatars.some((avatar) =>
    avatar.prompt.toLowerCase().includes(normalizedSearch)
  );
}

export function getCollectionPreviewLabel(
  collectionRootId: string,
  avatars: Avatar[]
): string {
  if (collectionRootId === ALL_COLLECTION_ID) return 'All Avatars';
  if (collectionRootId === STANDALONE_COLLECTION_ID) return 'Standalone avatars';

  const normalized = normalizeAvatarLineage(avatars);
  const avatarById = new Map(normalized.map((avatar) => [avatar.id, avatar]));
  const root = avatarById.get(collectionRootId);
  if (root) return truncateCollectionLabel(root.prompt);

  const members = getAvatarsInCollection(normalized, collectionRootId);
  return members[0] ? truncateCollectionLabel(members[0].prompt) : 'Collection';
}
