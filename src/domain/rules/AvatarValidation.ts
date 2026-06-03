/**
 * [LAYER: DOMAIN]
 */
// [DOMAIN LAYER] Pure business rules — no I/O, no React, no external dependencies

import { Avatar } from '../models/Avatar';
import { validateAvatarLineage } from './CollectionLineage';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateAvatar(
  avatar: Avatar,
  knownAvatars: Avatar[] = []
): ValidationResult {
  const errors: string[] = [];

  if (!avatar.id || avatar.id.trim().length === 0) {
    errors.push('Avatar must have a non-empty id');
  }

  if (!avatar.imageData || avatar.imageData.trim().length === 0) {
    errors.push('Avatar must have image data');
  }

  if (!avatar.prompt || avatar.prompt.trim().length === 0) {
    errors.push('Avatar must have a prompt');
  }

  if (avatar.createdAt <= 0) {
    errors.push('Avatar must have a valid creation timestamp');
  }

  if (avatar.parentId && avatar.parentId.length > 160) {
    errors.push('Parent reference is too long.');
  }

  if (avatar.collectionId && avatar.collectionId.length > 160) {
    errors.push('Collection reference is too long.');
  }

  const avatarById = new Map(knownAvatars.map((entry) => [entry.id, entry]));
  if (!avatarById.has(avatar.id)) {
    avatarById.set(avatar.id, avatar);
  }

  errors.push(...validateAvatarLineage(avatar, avatarById));

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function isStorageAvailable(
  currentCount: number,
  limit: number
): boolean {
  return currentCount < limit;
}

export function getStorageWarning(
  currentCount: number,
  limit: number
): string | null {
  if (limit === Infinity) return null;
  const remaining = limit - currentCount;
  if (remaining <= 0) return `Storage full (${limit}/${limit}). Delete avatars or upgrade.`;
  if (remaining <= 3) return `Nearly full: ${remaining} slot(s) remaining.`;
  return null;
}