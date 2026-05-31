/**
 * [LAYER: INFRASTRUCTURE]
 */
// [INFRASTRUCTURE LAYER] Trait data source — orchestrates trait factories into a usable library

import { Trait } from '../domain/models/Trait';
import { TraitManager } from '../../services/TraitFactories';

let cachedTraits: Trait[] | null = null;

export function getAllTraits(): Trait[] {
  if (!cachedTraits) {
    const manager = new TraitManager();
    cachedTraits = manager.getAllTraits();
  }
  return cachedTraits;
}

export function getTraitById(id: string): Trait | undefined {
  return getAllTraits().find((t) => t.id === id);
}

export function getTraitsByCategory(category: string): Trait[] {
  return getAllTraits().filter((t) => t.category === category);
}