/**
 * [LAYER: DOMAIN]
 *
 * Pure rules for parent-anchored avatar collections (batch base + style variants).
 */

import { Avatar } from '../models/Avatar';

export const ALL_COLLECTION_ID = 'all';
export const STANDALONE_COLLECTION_ID = '__standalone__';
export const BATCH_COLLECTION_PREFIX = 'batch-';
export const TREE_COLLECTION_PREFIX = 'col-';

/** Stable collection id for a variant tree or batch run (no random ids). */
export function deriveCollectionId(input: {
  existingCollectionId?: string | null;
  baseAvatarId?: string | null;
  batchId?: string | null;
  /** Authoritative id from batch API (`collection_<jobId>` on backend jobs). */
  apiCollectionId?: string | null;
}): string | undefined {
  const apiId = input.apiCollectionId?.trim();
  if (apiId) return apiId;

  const existing = input.existingCollectionId?.trim();
  if (existing) return existing;

  const batchId = input.batchId?.trim();
  if (batchId) return `${BATCH_COLLECTION_PREFIX}${batchId}`;

  const baseId = input.baseAvatarId?.trim();
  if (baseId) return `${TREE_COLLECTION_PREFIX}${baseId}`;

  return undefined;
}

export function estimateVariantBatchJobs(variantCount: number): number {
  return Math.max(0, variantCount) + 1;
}

/** Style-edit slots in a variant batch (base job is separate). */
export function getMaxStyleEditsPerBatch(maxBatchSize: number): number {
  return Math.max(0, maxBatchSize - 1);
}

export function estimateVariantBatchCredits(
  variantCount: number,
  creditsPerEdit: number
): number {
  return estimateVariantBatchJobs(variantCount) * creditsPerEdit;
}

/**
 * When the batch API reports a parent job id that is not a saved avatar id, use the
 * active Forge base (saved parent) so variants still attach to the library tree.
 */
export function resolveVariantBatchParentId(
  jobParentId: string | null | undefined,
  activeParentId: string | null | undefined,
  knownAvatarIds: ReadonlySet<string>
): string | undefined {
  if (activeParentId) {
    if (!jobParentId || !knownAvatarIds.has(jobParentId)) {
      return activeParentId;
    }
    return jobParentId;
  }
  return jobParentId ?? undefined;
}

/** Prefer explicit base (no parentId), then largest tree, then oldest base. */
export function pickCanonicalCollectionRoot(
  rootIds: string[],
  groups: Map<string, Avatar[]>,
  avatarById: Map<string, Avatar>
): string {
  if (rootIds.length === 0) return '';
  if (rootIds.length === 1) return rootIds[0];

  let bestId = rootIds[0];
  let bestScore = -Infinity;

  for (const rootId of rootIds) {
    const bucket = groups.get(rootId) ?? [];
    const root = avatarById.get(rootId);
    const explicitBase = root && !root.parentId ? 1000 : 0;
    const memberScore = bucket.length * 10;
    const ageScore = root ? -root.createdAt / 1e12 : 0;
    const score = explicitBase + memberScore + ageScore;
    if (score > bestScore) {
      bestScore = score;
      bestId = rootId;
    }
  }

  return bestId;
}

/** Forge base picker: trees with variants first, then newest. */
export function sortForgeBaseCandidates(avatars: Avatar[]): Avatar[] {
  const normalized = normalizeAvatarLineage(avatars);
  const avatarById = new Map(normalized.map((avatar) => [avatar.id, avatar]));
  const membersByRoot = new Map<string, number>();

  for (const avatar of normalized) {
    const rootId = resolveCollectionRootId(avatar, avatarById);
    membersByRoot.set(rootId, (membersByRoot.get(rootId) ?? 0) + 1);
  }

  return [...normalized].sort((a, b) => {
    const aMembers = membersByRoot.get(resolveCollectionRootId(a, avatarById)) ?? 1;
    const bMembers = membersByRoot.get(resolveCollectionRootId(b, avatarById)) ?? 1;
    if (aMembers !== bMembers) return bMembers - aMembers;
    return b.createdAt - a.createdAt;
  });
}

export function countLineageRepairTargets(avatars: Avatar[]): number {
  const before = normalizeAvatarLineage(avatars);
  const after = repairCollectionLineage(before);
  return avatarsNeedLineageRepair(before, after).length;
}

export function getLineageHealthIssues(avatars: Avatar[]): string[] {
  const normalized = normalizeAvatarLineage(avatars);
  const issues: string[] = [];

  const missingCollectionId = normalized.filter(
    (avatar) => avatar.parentId && !avatar.collectionId
  );
  if (missingCollectionId.length > 0) {
    issues.push(
      `${missingCollectionId.length} variant${missingCollectionId.length === 1 ? '' : 's'} missing a shared collection id`
    );
  }

  const orphanParents = normalized.filter(
    (avatar) => avatar.parentId && !normalized.some((peer) => peer.id === avatar.parentId)
  );
  if (orphanParents.length > 0) {
    issues.push(
      `${orphanParents.length} variant${orphanParents.length === 1 ? '' : 's'} reference a missing parent`
    );
  }

  return issues;
}

export function summarizeLibraryCollections(avatars: Avatar[]): {
  variantCollectionCount: number;
  standaloneCount: number;
  totalAvatars: number;
  linkedVariantCount: number;
} {
  const previews = buildCollectionPreviews(avatars);
  const { variantCollections, standalone } = partitionCollectionPreviews(previews);
  const linkedVariantCount = variantCollections.reduce(
    (total, preview) => total + Math.max(0, preview.variantCount - 1),
    0
  );

  return {
    variantCollectionCount: variantCollections.length,
    standaloneCount: standalone?.variantCount ?? 0,
    totalAvatars: avatars.length,
    linkedVariantCount,
  };
}

const sortNewest = (list: Avatar[]): Avatar[] =>
  [...list].sort((a, b) => b.createdAt - a.createdAt);

/** Backfill collectionId on a parent when a variant arrives first. */
export function patchParentCollectionId(
  avatars: Avatar[],
  parentId: string,
  collectionId: string
): Avatar[] {
  const parentIndex = avatars.findIndex((avatar) => avatar.id === parentId);
  if (parentIndex < 0) return avatars;

  const parent = avatars[parentIndex];
  if (parent.collectionId === collectionId) return avatars;

  const next = [...avatars];
  next[parentIndex] = { ...parent, collectionId };
  return next;
}

/** Prepend a new avatar and normalize lineage (parent collectionId backfill included). */
export function prependAvatarWithLineage(
  existing: Avatar[],
  newAvatar: Avatar,
  lineage: { parentId?: string; collectionId?: string } = {}
): Avatar[] {
  let avatars = [newAvatar, ...existing];
  if (lineage.parentId && lineage.collectionId) {
    avatars = patchParentCollectionId(avatars, lineage.parentId, lineage.collectionId);
  }
  return normalizeAvatarLineage(avatars);
}

/** Canonical stored shape — omits empty lineage fields for Firestore merge writes. */
export function toStoredAvatar(avatar: Avatar): Avatar {
  const parentId = avatar.parentId === avatar.id ? undefined : avatar.parentId;
  return {
    id: avatar.id,
    imageData: avatar.imageData,
    prompt: avatar.prompt,
    createdAt: avatar.createdAt,
    ...(parentId ? { parentId } : {}),
    ...(avatar.collectionId ? { collectionId: avatar.collectionId } : {}),
    ...(avatar.gachaTier ? { gachaTier: avatar.gachaTier } : {}),
  };
}

export function mergeAvatarsById(...groups: Avatar[][]): Avatar[] {
  const byId = new Map<string, Avatar>();
  for (const group of groups) {
    for (const avatar of group) {
      byId.set(avatar.id, avatar);
    }
  }
  return [...byId.values()];
}

export function sortCollectionMembersBaseFirst(
  members: Avatar[],
  rootId: string
): Avatar[] {
  return [...members].sort((a, b) => {
    const aIsBase = a.id === rootId ? 1 : 0;
    const bIsBase = b.id === rootId ? 1 : 0;
    if (aIsBase !== bIsBase) return bIsBase - aIsBase;
    return b.createdAt - a.createdAt;
  });
}

export function avatarsNeedLineageRepair(before: Avatar[], after: Avatar[]): Avatar[] {
  const beforeById = new Map(before.map((avatar) => [avatar.id, avatar]));
  return after.filter((avatar) => {
    const prev = beforeById.get(avatar.id);
    if (!prev) return false;
    return (
      prev.collectionId !== avatar.collectionId ||
      prev.parentId !== avatar.parentId
    );
  });
}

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

  // Drop parentId when the referenced parent no longer exists locally or in Firestore sync.
  for (const avatar of [...byId.values()]) {
    if (!avatar.parentId || byId.has(avatar.parentId)) continue;
    const { parentId: _removed, ...rest } = avatar;
    byId.set(avatar.id, rest);
  }

  return sortNewest([...byId.values()].map(toStoredAvatar));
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

  const root = avatarById.get(collectionRootId);
  const sharedCollectionId =
    root?.collectionId ??
    normalized
      .filter((avatar) => resolveCollectionRootId(avatar, avatarById) === collectionRootId)
      .find((avatar) => avatar.collectionId)?.collectionId;

  return sortNewest(
    normalized.filter((avatar) => {
      if (resolveCollectionRootId(avatar, avatarById) === collectionRootId) return true;
      if (sharedCollectionId && avatar.collectionId === sharedCollectionId) return true;
      return false;
    })
  );
}

function collectionIdPriority(collectionId: string): number {
  if (collectionId.startsWith(TREE_COLLECTION_PREFIX)) return 3;
  if (collectionId.startsWith(BATCH_COLLECTION_PREFIX)) return 2;
  if (collectionId.startsWith('collection_')) return 1;
  return 0;
}

function pickPreferredTreeCollectionId(
  members: Avatar[],
  rootId: string
): string | undefined {
  const root = members.find((member) => member.id === rootId);
  const ids = members
    .map((member) => member.collectionId)
    .filter((id): id is string => Boolean(id));

  if (ids.length === 0) {
    return deriveCollectionId({ baseAvatarId: rootId });
  }

  if (root?.collectionId) return root.collectionId;

  return [...ids].sort((a, b) => collectionIdPriority(b) - collectionIdPriority(a))[0];
}

/** Unify mismatched collectionId values across members of the same parent tree. */
export function alignTreeCollectionIds(avatars: Avatar[]): Avatar[] {
  const normalized = normalizeAvatarLineage(avatars);
  const avatarById = new Map(normalized.map((avatar) => [avatar.id, avatar]));
  const groups = new Map<string, Avatar[]>();

  for (const avatar of normalized) {
    const rootId = resolveCollectionRootId(avatar, avatarById);
    const bucket = groups.get(rootId) ?? [];
    bucket.push(avatar);
    groups.set(rootId, bucket);
  }

  let patched = normalized;

  for (const [rootId, members] of groups) {
    if (members.length < 2) continue;

    const preferred = pickPreferredTreeCollectionId(members, rootId);
    if (!preferred) continue;

    const needsAlign = members.some((member) => member.collectionId !== preferred);
    if (!needsAlign) continue;

    const memberIds = new Set(members.map((member) => member.id));
    patched = patched.map((avatar) =>
      memberIds.has(avatar.id) ? { ...avatar, collectionId: preferred } : avatar
    );
  }

  return normalizeAvatarLineage(patched);
}

/** Assign shared collectionId to multi-avatar trees that were saved without one. */
export function repairMissingCollectionIds(avatars: Avatar[]): Avatar[] {
  const normalized = normalizeAvatarLineage(avatars);
  const avatarById = new Map(normalized.map((avatar) => [avatar.id, avatar]));
  const groups = new Map<string, Avatar[]>();

  for (const avatar of normalized) {
    const rootId = resolveCollectionRootId(avatar, avatarById);
    const bucket = groups.get(rootId) ?? [];
    bucket.push(avatar);
    groups.set(rootId, bucket);
  }

  let patched = normalized;

  for (const [rootId, members] of groups) {
    if (members.length < 2) continue;
    if (members.some((member) => member.collectionId)) continue;

    const collectionId = deriveCollectionId({ baseAvatarId: rootId });
    if (!collectionId) continue;

    const memberIds = new Set(members.map((member) => member.id));
    patched = patched.map((avatar) =>
      memberIds.has(avatar.id) ? { ...avatar, collectionId } : avatar
    );
  }

  return normalizeAvatarLineage(patched);
}

/** Full client-side lineage repair: backfill ids, align trees, normalize. */
export function repairCollectionLineage(avatars: Avatar[]): Avatar[] {
  return normalizeAvatarLineage(
    alignTreeCollectionIds(repairMissingCollectionIds(avatars))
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

  if (avatar.parentId && !avatarById.has(avatar.parentId)) {
    errors.push('Parent avatar is not available in the library.');
  }

  if (avatar.parentId) {
    const visited = new Set<string>();
    let current: Avatar | undefined = avatar;

    while (current?.parentId) {
      if (visited.has(current.id)) {
        errors.push('Circular parent chain detected.');
        break;
      }
      visited.add(current.id);
      current = avatarById.get(current.parentId);
      if (!current) break;
    }
  }

  return errors;
}

/** Shareable dashboard path for a parent-anchored collection. */
export function getCollectionDetailPath(
  collectionRootId: string,
  options?: { focusAvatarId?: string }
): string {
  if (options?.focusAvatarId) {
    return `/dashboard/collections?focus=${encodeURIComponent(options.focusAvatarId)}`;
  }
  return `/dashboard/collections?collection=${encodeURIComponent(collectionRootId)}`;
}

export type CollectionContext = {
  rootId: string;
  rootAvatar: Avatar | null;
  memberCount: number;
  variantCount: number;
  collectionId: string | null;
  isBase: boolean;
};

export function getCollectionContext(
  avatar: Avatar,
  avatars: Avatar[]
): CollectionContext {
  const normalized = normalizeAvatarLineage(avatars);
  const avatarById = new Map(normalized.map((entry) => [entry.id, entry]));
  const rootId = resolveCollectionRootId(avatar, avatarById);
  const members = getAvatarsInCollection(normalized, rootId);

  return {
    rootId,
    rootAvatar: avatarById.get(rootId) ?? null,
    memberCount: members.length,
    variantCount: Math.max(0, members.length - 1),
    collectionId: getCollectionFirestoreId(rootId, normalized),
    isBase: isCollectionBase(avatar, avatarById),
  };
}

export type CollectionPreviewData = {
  id: string;
  label: string;
  subtitle: string;
  rootAvatar: Avatar | null;
  /** Shared batch collection id when present on the base avatar */
  collectionId: string | null;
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

  // Merge separate root buckets that share the same indexed collectionId.
  const canonicalRootByCollectionId = new Map<string, string>();
  for (const [rootId, bucket] of [...groups.entries()]) {
    const collectionId = bucket.find((avatar) => avatar.collectionId)?.collectionId;
    if (!collectionId || bucket.length < 2) continue;

    const canonicalRoot = canonicalRootByCollectionId.get(collectionId);
    if (!canonicalRoot) {
      canonicalRootByCollectionId.set(collectionId, rootId);
      continue;
    }

    if (canonicalRoot === rootId) continue;

    const preferred = pickCanonicalCollectionRoot([canonicalRoot, rootId], groups, avatarById);
    const absorbId = preferred === canonicalRoot ? rootId : canonicalRoot;
    const target = groups.get(preferred) ?? [];
    const source = groups.get(absorbId) ?? [];
    const mergedById = new Map<string, Avatar>();
    for (const avatar of [...target, ...source]) {
      mergedById.set(avatar.id, avatar);
    }
    groups.set(preferred, [...mergedById.values()]);
    groups.delete(absorbId);
    canonicalRootByCollectionId.set(collectionId, preferred);
  }

  const allSorted = sortNewest(normalized);
  const previews: CollectionPreviewData[] = [
    {
      id: ALL_COLLECTION_ID,
      label: 'All Avatars',
      subtitle: `${allSorted.length} saved avatar${allSorted.length === 1 ? '' : 's'}`,
      rootAvatar: null,
      collectionId: null,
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
      collectionId: root.collectionId ?? sorted.find((a) => a.collectionId)?.collectionId ?? null,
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
      collectionId: null,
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
  if (preview.collectionId?.toLowerCase().includes(normalizedSearch)) return true;
  return preview.avatars.some((avatar) =>
    avatar.prompt.toLowerCase().includes(normalizedSearch) ||
    avatar.collectionId?.toLowerCase().includes(normalizedSearch) ||
    avatar.parentId?.toLowerCase().includes(normalizedSearch)
  );
}

/** All avatar ids belonging to a collection bucket (for bulk delete). */
export function getCollectionMemberIds(
  avatars: Avatar[],
  collectionRootId: string
): string[] {
  return getAvatarsInCollection(avatars, collectionRootId).map((avatar) => avatar.id);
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

export function getCollectionFirestoreId(
  collectionRootId: string,
  avatars: Avatar[]
): string | null {
  if (
    collectionRootId === ALL_COLLECTION_ID ||
    collectionRootId === STANDALONE_COLLECTION_ID
  ) {
    return null;
  }
  const normalized = normalizeAvatarLineage(avatars);
  const root = normalized.find((avatar) => avatar.id === collectionRootId);
  if (root?.collectionId) return root.collectionId;
  const members = getAvatarsInCollection(normalized, collectionRootId);
  return members.find((avatar) => avatar.collectionId)?.collectionId ?? null;
}

export function partitionCollectionPreviews(previews: CollectionPreviewData[]): {
  all: CollectionPreviewData | null;
  variantCollections: CollectionPreviewData[];
  standalone: CollectionPreviewData | null;
} {
  const all = previews.find((p) => p.id === ALL_COLLECTION_ID) ?? null;
  const standalone = previews.find((p) => p.id === STANDALONE_COLLECTION_ID) ?? null;
  const variantCollections = previews.filter(
    (p) => p.id !== ALL_COLLECTION_ID && p.id !== STANDALONE_COLLECTION_ID && p.isMultiVariant
  );
  return { all, variantCollections, standalone };
}
