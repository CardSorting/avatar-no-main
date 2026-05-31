/**
 * [LAYER: DOMAIN]
 */
// [DOMAIN LAYER] Pure business entity — no I/O, no React, no external dependencies

export interface Avatar {
  id: string;
  imageData: string;
  prompt: string;
  createdAt: number;
  parentId?: string;
  category?: 'Favorites' | 'Remixes' | 'Drafts' | string;
}

export function createAvatar(params: {
  id: string;
  imageData: string;
  prompt: string;
  parentId?: string;
  category?: string;
}): Avatar {
  return {
    id: params.id,
    imageData: params.imageData,
    prompt: params.prompt,
    createdAt: Date.now(),
    ...(params.parentId ? { parentId: params.parentId } : {}),
    ...(params.category ? { category: params.category } : {}),
  };
}

export function isAvatar(value: unknown): value is Avatar {
  if (!value || typeof value !== 'object') return false;
  const a = value as Record<string, unknown>;
  return (
    typeof a.id === 'string' &&
    typeof a.imageData === 'string' &&
    typeof a.prompt === 'string' &&
    typeof a.createdAt === 'number'
  );
}