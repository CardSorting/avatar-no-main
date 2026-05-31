/**
 * [LAYER: DOMAIN]
 */
// [DOMAIN LAYER] Pure value object — no I/O, no React, no external dependencies

export type RarityLevel = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface Rarity {
  level: RarityLevel;
  score: number;
  label: string;
}

const RARITY_THRESHOLDS: { min: number; level: RarityLevel; label: string }[] = [
  { min: 90, level: 'legendary', label: 'Legendary' },
  { min: 70, level: 'epic', label: 'Epic' },
  { min: 50, level: 'rare', label: 'Rare' },
  { min: 25, level: 'uncommon', label: 'Uncommon' },
  { min: 0, level: 'common', label: 'Common' },
];

export function computeRarity(traitCount: number, uniqueCategories: number): Rarity {
  const score = Math.min(100, traitCount * 10 + uniqueCategories * 15);
  const config = RARITY_THRESHOLDS.find((t) => score >= t.min) ?? RARITY_THRESHOLDS[4];
  return { level: config.level, score, label: config.label };
}