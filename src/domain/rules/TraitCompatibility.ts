/**
 * [LAYER: DOMAIN]
 */
// [DOMAIN LAYER] Pure business rules — no I/O, no React, no external dependencies

import { Trait, TraitCategory } from '../models/Trait';

/**
 * Trait compatibility matrix defines which trait categories can coexist.
 */
const INCOMPATIBLE_CATEGORIES: [TraitCategory, TraitCategory][] = [
  [TraitCategory.BACKGROUND, TraitCategory.ATMOSPHERE],
];

const COMPATIBILITY_OVERRIDES: Record<string, string[]> = {
  'bg-space': ['atmo-rain', 'atmo-sparks'],
  'bg-city': ['atmo-fog', 'atmo-rain'],
};

export function areTraitsCompatible(a: Trait, b: Trait): boolean {
  // Same category: only compatible if they're the same trait
  if (a.category === b.category) return a.id === b.id;

  // Check incompatibility matrix
  const isIncompatible = INCOMPATIBLE_CATEGORIES.some(
    ([catA, catB]) =>
      (a.category === catA && b.category === catB) ||
      (a.category === catB && b.category === catA)
  );
  if (isIncompatible) return false;

  // Check overrides
  const overrideA = COMPATIBILITY_OVERRIDES[a.id];
  if (overrideA && !overrideA.includes(b.id)) return false;
  const overrideB = COMPATIBILITY_OVERRIDES[b.id];
  if (overrideB && !overrideB.includes(a.id)) return false;

  return true;
}

export function getCompatibleTraits(
  trait: Trait,
  allTraits: Trait[]
): Trait[] {
  return allTraits.filter((other) => areTraitsCompatible(trait, other));
}

export function getIncompatibleCategories(
  category: TraitCategory
): TraitCategory[] {
  return INCOMPATIBLE_CATEGORIES
    .filter(([a, b]) => a === category || b === category)
    .map(([a, b]) => (a === category ? b : a));
}