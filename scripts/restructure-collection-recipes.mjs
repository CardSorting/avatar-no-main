#!/usr/bin/env node
/**
 * Restructures flat collection-recipes.json styleEdits into categorized tiers.
 * Run: node scripts/restructure-collection-recipes.mjs
 */

import fs from 'node:fs';
import {
  categoryAssignments,
  categoryMeta,
  recipesPath,
  loadRecipes,
  buildGachaCategoryBasePrompt,
} from './collection-recipes-lib.mjs';

const recipes = loadRecipes();
const byId = new Map((recipes.styleEdits || []).map((edit) => [edit.id, edit]));

const categories = Object.entries(categoryAssignments).map(([id, editIds]) => {
  const meta = categoryMeta[id];
  const styleEdits = editIds.map((editId) => {
    const edit = byId.get(editId);
    if (!edit) throw new Error(`Missing style edit: ${editId}`);
    return edit;
  });

  return {
    id,
    name: meta.name,
    description: meta.description,
    basePrompt: buildGachaCategoryBasePrompt(id),
    collectionTiers: [
      {
        tier: 1,
        styleEdits,
      },
      {
        tier: 2,
        parentTier: 1,
        styleEdits: [
          {
            id: `${id}_ascended`,
            recipe: meta.ascended,
          },
        ],
      },
    ],
  };
});

const assigned = new Set(Object.values(categoryAssignments).flat());
const unassigned = [...byId.keys()].filter((id) => !assigned.has(id));
if (unassigned.length > 0) {
  throw new Error(`Unassigned style edits: ${unassigned.join(', ')}`);
}

const next = {
  promptStrategy: 'base_edit_character_then_recipe',
  baseModel: 'flux-2-klein-9b',
  editModel: 'google/gemini-2.5-flash-image',
  basePrompt: buildGachaCategoryBasePrompt('mythic_beasts'),
  model: 'google/gemini-2.5-flash-image',
  categories,
};

fs.writeFileSync(recipesPath, `${JSON.stringify(next, null, 2)}\n`);
console.log(`Wrote ${categories.length} categories to ${recipesPath}`);
