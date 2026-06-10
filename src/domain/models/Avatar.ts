/**
 * [LAYER: DOMAIN]
 */
// [DOMAIN LAYER] Pure business entity — no I/O, no React, no external dependencies

export type GachaTier = 'ur' | 'ssr' | 'sr' | 'r';

const GACHA_TIERS: ReadonlySet<GachaTier> = new Set(['ur', 'ssr', 'sr', 'r']);

export const DEFAULT_BATCH_AVATAR_PROMPT = 'Queued avatar result';

export interface Avatar {
  id: string;
  imageData: string;
  prompt: string;
  createdAt: number;
  parentId?: string;
  collectionId?: string;
  /** Gacha band assigned at batch creation (ur | ssr | sr | r). */
  gachaTier?: GachaTier;
}

/** Canonical input shape for avatars produced by the batch pipeline. */
export interface BatchAvatarJobInput {
  jobId: string;
  imageUrl: string;
  prompt?: string | null;
  parentJobId?: string | null;
  collectionId?: string | null;
  gachaTier?: GachaTier | null;
}

export function parseGachaTier(value: unknown): GachaTier | undefined {
  return typeof value === 'string' && GACHA_TIERS.has(value as GachaTier)
    ? (value as GachaTier)
    : undefined;
}

export function createAvatar(params: {
  id: string;
  imageData: string;
  prompt: string;
  parentId?: string;
  collectionId?: string;
  gachaTier?: GachaTier;
}): Avatar {
  return {
    id: params.id,
    imageData: params.imageData,
    prompt: params.prompt,
    createdAt: Date.now(),
    ...(params.parentId ? { parentId: params.parentId } : {}),
    ...(params.collectionId ? { collectionId: params.collectionId } : {}),
    ...(params.gachaTier ? { gachaTier: params.gachaTier } : {}),
  };
}

/**
 * Builds a domain avatar from a completed batch job plus resolved lineage fields.
 * Returns null when required job fields are missing.
 */
export function createAvatarFromBatchJob(
  job: BatchAvatarJobInput,
  lineage: { parentId?: string; collectionId?: string } = {},
  options?: {
    compactPrompt?: (value: unknown) => string;
    defaultPrompt?: string;
  }
): Avatar | null {
  if (!job.jobId || !job.imageUrl) return null;

  const compactPrompt =
    options?.compactPrompt ??
    ((value: unknown) => (typeof value === 'string' ? value.trim() : ''));
  const defaultPrompt = options?.defaultPrompt ?? DEFAULT_BATCH_AVATAR_PROMPT;
  const prompt = compactPrompt(job.prompt) || defaultPrompt;
  const gachaTier = parseGachaTier(job.gachaTier);

  return createAvatar({
    id: job.jobId,
    imageData: job.imageUrl,
    prompt,
    ...lineage,
    ...(gachaTier ? { gachaTier } : {}),
  });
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
