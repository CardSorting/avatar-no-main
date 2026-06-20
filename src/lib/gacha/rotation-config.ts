/** Gacha featured-banner rotation settings (docs/gacha-system.md). */
export const ROTATION_DURATION_SECONDS = Number(process.env.GACHA_ROTATION_DURATION_SECONDS ?? 86400);
export const ROTATION_PER_CYCLE = Number(process.env.GACHA_ROTATION_PER_CYCLE ?? 3);
/** Anchor epoch for deterministic global cycle index (2025-01-01T00:00:00Z). */
export const ROTATION_EPOCH_SECONDS = Number(process.env.GACHA_ROTATION_EPOCH ?? 1735689600);
