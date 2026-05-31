/**
 * [LAYER: DOMAIN]
 */
// [DOMAIN LAYER] Pure business rules — no I/O, no React, no external dependencies

import { Avatar } from '../models/Avatar';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateAvatar(avatar: Avatar): ValidationResult {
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