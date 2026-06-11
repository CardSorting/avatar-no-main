#!/usr/bin/env node
/**
 * Shared gacha catalog builders used by sync-gacha-from-collections.mjs.
 *
 * Collection characters share a category blueprint with layered accent slots.
 * Mix depth and accent pools are balanced per gacha tier (SSR/SR/R).
 */

import {
  CATEGORY_ACCENT_VARIANTS,
  CATEGORY_MASTERWORK,
  CATEGORY_R_ACCENT_VARIANTS,
  CATEGORY_SPOTLIGHT_VARIANTS,
  CASE_TOTAL,
  EXPECTED_VARIATIONS_PER_CHARACTER,
  R_PRINT_VARIANTS,
  SR_PRINT_VARIANTS,
  printRunForVariation,
} from './variant-pools/index.mjs';
import { categoryMeta } from './collection-recipes-lib.mjs';

export const COLLECTION_BLUEPRINT_ID = 'collection-standard';
export const BLUEPRINT_FORMAT = 'layer-blueprint-v2';

/** Layer depth and accent-tier guardrails per gacha rarity. */
export const MIX_TIER_POLICIES = {
  ssr: {
    minLayers: 3,
    maxLayers: 4,
    allowedTiers: ['ssr', 'sr'],
  },
  sr: {
    minLayers: 4,
    maxLayers: 4,
    allowedTiers: ['sr'],
  },
  r: {
    minLayers: 4,
    maxLayers: 5,
    allowedTiers: ['r'],
  },
};

export function clone(value) {
  return structuredClone(value);
}

export function mergeRecipe(base, overlay) {
  const out = clone(base || {});

  for (const [key, value] of Object.entries(overlay || {})) {
    if (value && typeof value === 'object' && value.description && out[key]?.description) {
      out[key] = { description: `${out[key].description}; ${value.description}` };
    } else if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      out[key] &&
      typeof out[key] === 'object'
    ) {
      out[key] = { ...out[key], ...value };
    } else {
      out[key] = clone(value);
    }
  }

  return out;
}

function categoryAccentVariants(categoryId) {
  return (CATEGORY_ACCENT_VARIANTS[categoryId] || []).map((variant) => ({
    ...variant,
    gachaTier: 'sr',
  }));
}

function categoryRAccentVariants(categoryId) {
  return (CATEGORY_R_ACCENT_VARIANTS[categoryId] || []).map((variant) => ({
    ...variant,
    gachaTier: 'r',
  }));
}

function accentTier(variant, accents) {
  return accents[variant.id]?.gachaTier || variant.gachaTier || 'r';
}

function filterPool(pool, allowedTiers, accents) {
  return (pool || []).filter((variant) => allowedTiers.includes(accentTier(variant, accents)));
}

function pickFromPool(pool, { used, sectionUsed, index, pass, preferNewSection = true }) {
  const ranked = pool
    .map((variant, i) => {
      if (used.has(variant.id)) return null;

      const sectionPenalty =
        preferNewSection && variant.section && sectionUsed.has(variant.section) ? 100 : 0;
      const order = (index + pass + i) % Math.max(pool.length, 1);

      return { variant, order: sectionPenalty + order };
    })
    .filter(Boolean)
    .sort((a, b) => a.order - b.order);

  return ranked[0]?.variant || null;
}

/**
 * Balanced layer mixer:
 * - tier-appropriate depth (SSR 3–4, SR 4, R 4–5)
 * - only accents from allowed gacha tiers
 * - alternates theme/finish pools
 * - prefers unique recipe sections before repeating
 */
export function mixBalancedLayers({ primary, slotTier, poolDefs, index, accents }) {
  const policy = MIX_TIER_POLICIES[slotTier] || MIX_TIER_POLICIES.r;
  const span = policy.maxLayers - policy.minLayers + 1;
  const target = policy.minLayers + (span > 1 ? index % span : 0);

  const layers = [primary.id];
  const used = new Set([primary.id]);
  const sectionUsed = new Set(primary.section ? [primary.section] : []);

  const activePools = poolDefs
    .map((def) => ({
      ...def,
      pool: filterPool(def.pool, policy.allowedTiers, accents),
    }))
    .filter((def) => def.pool.length > 0);

  if (activePools.length === 0) return layers;

  let pass = 0;
  while (layers.length < target && pass < 48) {
    const def = activePools[pass % activePools.length];
    let picked = pickFromPool(def.pool, { used, sectionUsed, index, pass });

    if (!picked) {
      picked = pickFromPool(def.pool, {
        used,
        sectionUsed,
        index,
        pass,
        preferNewSection: false,
      });
    }

    if (!picked) {
      pass += 1;
      continue;
    }

    layers.push(picked.id);
    used.add(picked.id);
    if (picked.section) sectionUsed.add(picked.section);
    pass += 1;
  }

  return layers;
}

export function buildAccentCatalog() {
  const accents = {};

  const add = (variant, gachaTier) => {
    accents[variant.id] = {
      section: variant.section,
      description: variant.description,
      gachaTier,
    };
  };

  for (const variant of SR_PRINT_VARIANTS) add(variant, 'sr');
  for (const variant of R_PRINT_VARIANTS) add(variant, 'r');

  for (const variants of Object.values(CATEGORY_ACCENT_VARIANTS)) {
    for (const variant of variants) add(variant, 'sr');
  }

  for (const variants of Object.values(CATEGORY_R_ACCENT_VARIANTS)) {
    for (const variant of variants) add(variant, 'r');
  }

  for (const variant of Object.values(CATEGORY_SPOTLIGHT_VARIANTS)) {
    add(variant, 'ssr');
  }

  return accents;
}

export function buildCategorySlots(category) {
  const accents = buildAccentCatalog();
  const categoryAccents = categoryAccentVariants(category.id);
  const categoryRAccents = categoryRAccentVariants(category.id);
  const spotlightVariant = CATEGORY_SPOTLIGHT_VARIANTS[category.id];

  const spotlightSlots = spotlightVariant
    ? [
        {
          id: spotlightVariant.id,
          gachaTier: 'ssr',
          collectionTier: 1,
          variantKind: 'mixed_spotlight',
          layers: mixBalancedLayers({
            primary: spotlightVariant,
            slotTier: 'ssr',
            poolDefs: [
              { role: 'theme', pool: categoryAccents },
              { role: 'finish', pool: SR_PRINT_VARIANTS },
            ],
            index: 0,
            accents,
          }),
        },
      ]
    : [];

  const categoryAccentSlots = categoryAccents.map((variant, index) => ({
    id: variant.id,
    gachaTier: 'sr',
    collectionTier: 1,
    variantKind: 'mixed_category_accent',
    layers: mixBalancedLayers({
      primary: variant,
      slotTier: 'sr',
      poolDefs: [
        { role: 'finish', pool: SR_PRINT_VARIANTS },
        { role: 'theme', pool: categoryAccents },
      ],
      index,
      accents,
    }),
  }));

  const srPrintSlots = SR_PRINT_VARIANTS.map((variant, index) => ({
    id: variant.id,
    gachaTier: variant.gachaTier,
    collectionTier: 1,
    variantKind: 'mixed_sr_print',
    layers: mixBalancedLayers({
      primary: variant,
      slotTier: 'sr',
      poolDefs: [
        { role: 'theme', pool: categoryAccents },
        { role: 'finish', pool: SR_PRINT_VARIANTS },
      ],
      index: index + 11,
      accents,
    }),
  }));

  const categoryRSlots = categoryRAccents.map((variant, index) => ({
    id: variant.id,
    gachaTier: 'r',
    collectionTier: 1,
    variantKind: 'mixed_category_r_accent',
    layers: mixBalancedLayers({
      primary: variant,
      slotTier: 'r',
      poolDefs: [
        { role: 'finish', pool: R_PRINT_VARIANTS },
        { role: 'theme', pool: categoryRAccents },
      ],
      index,
      accents,
    }),
  }));

  const rPrintSlots = R_PRINT_VARIANTS.map((variant, index) => ({
    id: variant.id,
    gachaTier: variant.gachaTier,
    collectionTier: 1,
    variantKind: 'mixed_r_print',
    layers: mixBalancedLayers({
      primary: variant,
      slotTier: 'r',
      poolDefs: [
        { role: 'theme', pool: categoryRAccents },
        { role: 'finish', pool: R_PRINT_VARIANTS },
      ],
      index: index + 23,
      accents,
    }),
  }));

  const slots = [
    {
      id: 'archetype',
      gachaTier: 'ssr',
      collectionTier: 1,
      variantKind: 'signature',
      base: 'archetype',
    },
    ...spotlightSlots,
    {
      id: 'ascended',
      gachaTier: 'ur',
      collectionTier: 2,
      variantKind: 'signature',
      base: 'ascended',
    },
    {
      id: 'mythic',
      gachaTier: 'ur',
      collectionTier: 3,
      variantKind: 'masterwork',
      base: 'mythic',
    },
    ...categoryAccentSlots,
    ...srPrintSlots,
    ...categoryRSlots,
    ...rPrintSlots,
  ];

  const tierCounts = slots.reduce(
    (acc, slot) => {
      acc[slot.gachaTier] = (acc[slot.gachaTier] || 0) + 1;
      return acc;
    },
    { ur: 0, ssr: 0, sr: 0, r: 0 },
  );

  const slotsWithPrintRuns = slots.map((slot) => ({
    ...slot,
    copiesPerCase: printRunForVariation(slot.gachaTier, tierCounts),
  }));

  return { slots: slotsWithPrintRuns, tierCounts };
}

export function buildCollectionBlueprint(recipes) {
  const accents = buildAccentCatalog();
  const categories = {};

  for (const category of recipes.categories || []) {
    const { slots, tierCounts } = buildCategorySlots(category);
    const meta = categoryMeta[category.id] || {};

    categories[category.id] = {
      spotlight: CATEGORY_SPOTLIGHT_VARIANTS[category.id]?.id || null,
      tierCounts,
      ascendedOverlay: meta.ascended || {},
      mythicOverlay: CATEGORY_MASTERWORK[category.id] || meta.ascended || {},
      slots,
    };
  }

  const sample = categories[recipes.categories?.[0]?.id];

  return {
    id: COLLECTION_BLUEPRINT_ID,
    format: BLUEPRINT_FORMAT,
    version: 2,
    caseTotal: CASE_TOTAL,
    expectedVariationsPerCharacter: EXPECTED_VARIATIONS_PER_CHARACTER,
    accents,
    categories,
    tierCounts: sample?.tierCounts || {},
    mixTierPolicies: MIX_TIER_POLICIES,
  };
}

/** Expand layered slots into full variation payloads (used by tests / legacy tooling). */
export function expandSlotsToVariations(category, edit, slots) {
  const characterName = recipeIdToName(edit.id);
  const archetypeRecipe = edit.recipe;
  const ascendedRecipe = mergeRecipe(archetypeRecipe, categoryMeta[category.id]?.ascended || {});
  const mythicRecipe = mergeRecipe(
    ascendedRecipe,
    CATEGORY_MASTERWORK[category.id] || categoryMeta[category.id]?.ascended || {},
  );

  const meta = {
    collectionCategory: category.id,
    collectionRecipeId: edit.id,
  };

  const accents = buildAccentCatalog();

  const resolveBase = (base) => {
    switch (base) {
      case 'ascended':
        return ascendedRecipe;
      case 'mythic':
        return mythicRecipe;
      default:
        return archetypeRecipe;
    }
  };

  const applyLayers = (baseRecipe, layerIds = []) => {
    let recipe = clone(baseRecipe);
    for (const layerId of layerIds) {
      const accent = accents[layerId];
      if (!accent) continue;
      recipe = mergeRecipe(recipe, { [accent.section]: { description: accent.description } });
    }
    return recipe;
  };

  return slots.map((slot) => {
    const baseRecipe = slot.base ? resolveBase(slot.base) : archetypeRecipe;
    const recipe = applyLayers(baseRecipe, slot.layers || []);

    return {
      id: slot.id,
      name: slot.id === 'archetype' ? characterName : `${characterName} — ${titleCaseSlot(slot.id)}`,
      recipe: {
        ...recipe,
        ...meta,
        collectionTier: slot.collectionTier,
        gachaTier: slot.gachaTier,
        variantKind: slot.variantKind,
        printRun: { copiesPerCase: slot.copiesPerCase },
      },
    };
  });
}

function titleCaseSlot(slotId) {
  return slotId
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function recipeIdToCharacterId(recipeId) {
  return recipeId.replace(/^pfp_/, '');
}

export function recipeIdToName(recipeId) {
  return recipeId
    .replace(/^pfp_/, '')
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
