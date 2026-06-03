/**
 * [LAYER: DOMAIN]
 *
 * Legacy named-collection entity. Parent-anchored avatar groups in the studio
 * are modeled via `Avatar.parentId` / `Avatar.collectionId` and
 * `CollectionLineage` rules — not persisted as separate Collection documents.
 */
// [DOMAIN LAYER] Pure business entity — no I/O, no React, no external dependencies

import { Avatar } from './Avatar';

export interface Collection {
  id: string;
  name: string;
  description?: string;
  avatarIds: string[];
  createdAt: number;
  updatedAt: number;
}

export function createCollection(params: {
  id: string;
  name: string;
  description?: string;
}): Collection {
  const now = Date.now();
  return {
    id: params.id,
    name: params.name,
    description: params.description,
    avatarIds: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function addAvatarToCollection(
  collection: Collection,
  avatar: Avatar
): Collection {
  if (collection.avatarIds.includes(avatar.id)) return collection;
  return {
    ...collection,
    avatarIds: [...collection.avatarIds, avatar.id],
    updatedAt: Date.now(),
  };
}

export function removeAvatarFromCollection(
  collection: Collection,
  avatarId: string
): Collection {
  return {
    ...collection,
    avatarIds: collection.avatarIds.filter((id) => id !== avatarId),
    updatedAt: Date.now(),
  };
}