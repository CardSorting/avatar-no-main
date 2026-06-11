#!/usr/bin/env node
/**
 * Adds tier-3 mythic masterwork collection tiers to every category.
 * Run: node scripts/expand-collection-recipes.mjs
 */

import fs from 'node:fs';
import { recipesPath } from './collection-recipes-lib.mjs';

const recipes = JSON.parse(fs.readFileSync(recipesPath, 'utf8'));

for (const category of recipes.categories || []) {
  const tiers = category.collectionTiers || [];
  const hasTier3 = tiers.some((tier) => tier.tier === 3);

  if (hasTier3) continue;

  tiers.push({
    tier: 3,
    parentTier: 2,
    styleEdits: [
      {
        id: `${category.id}_mythic`,
        recipe: {
          vfx_sfx: {
            description: `category mythic transcendence aura for ${category.name}`,
          },
          additional_elements: {
            description: `signature ${category.name} spirit motifs orbiting the portrait frame`,
          },
          facial_expression: {
            description: 'ultimate collection masterwork expression, transcendent prestige presence',
          },
        },
      },
    ],
  });

  category.collectionTiers = tiers.sort((a, b) => a.tier - b.tier);
}

fs.writeFileSync(recipesPath, `${JSON.stringify(recipes, null, 2)}\n`);
console.log(`Expanded collection recipes with tier-3 masterwork tiers -> ${recipesPath}`);
