#!/usr/bin/env node
/**
 * Adds wave-18 collection characters (50) to collection-recipes.json
 * and updates categoryAssignments in collection-recipes-lib.mjs.
 *
 * Run: node scripts/add-wave18-characters.mjs && npm run sync:gacha
 */

import fs from 'node:fs';
import { categoryMeta, recipesPath } from './collection-recipes-lib.mjs';

const WAVE18_BY_CATEGORY = {
  mythic_beasts: [
    'The Fractured Picasso Prince',
    'Portrait of a Broken Lichtenstein Hero',
    'Portrait of a Brutalist Dream Prince',
    'The Neo-Noir Modigliani Prince',
    'The Neo-Expressionist Fox Spirit',
  ],
  abyssal_depths: [
    "Bacon's Screaming Choir Boy",
    'The Futurist Cathedral Singer',
    'Portrait of a Basquiat Cathedral Child',
    'Portrait of a Drowning Surrealist',
    'The Fluorescent Cathedral Oracle',
  ],
  fae_sylvan: [
    'Girl Painted in Rothko Silence',
    'The Klimt Gold Vein Dreamer',
    'Girl Beneath a Cy Twombly Sky',
    'Girl Framed in Brutalist Sunlight',
    'Girl Painted in Static and Gold',
  ],
  wild_frontier: [
    'The Basquiat Crowned Runaway',
    'Portrait of a Neon Hopper Drifter',
    'The Keith Haring Alley Saint',
    'The Caravaggio Lighting Delinquent',
    'Portrait of a Modern Myth Wanderer',
  ],
  undead_legion: [
    'The Egon Schiele Ghost Lover',
    'The Velvet Modigliani Vampire',
    'The Murakami Flower-Eyed Mourner',
    'The Oil-Stained Atelier Ghost',
    'The Hopper Apartment Vampire',
  ],
  dark_arcane: [
    'Portrait of a Deconstructed Idol',
    'Portrait of a Postmodern Shrine Witch',
    'Portrait of a Glitch Expressionist',
    'Portrait of a Warped Pop Idol',
    'The Gallery District Dream Eater',
  ],
  celestial_orders: [
    'The Warhol Neon Saint',
    'The Surrealist Convenience Store Angel',
    'The Basquiat Halo Boxer',
    'Portrait of a Digital Fresco Saint',
    'Portrait of an Urban Byzantine Angel',
  ],
  elemental_cosmic: [
    'Portrait of a Pollock Insomniac',
    'The Joan Mitchell Storm Child',
    'Girl Holding a Richter Blur',
    'Girl With a Kandinsky Mindstorm',
    'The Chrome Rothko Pilgrim',
  ],
  eastern_spirits: [
    'Boy With a Matisse Window Heart',
    'The Kusama Infinity Pilgrim',
    'The Dali Sleepwalker in Silk',
    'Boy Painted Like a Lucian Freud Winter',
    'Boy With a Velvet Cubist Heart',
  ],
  brutish_horde: [
    'Portrait of a Haring Street Prophet',
    'The De Chirico Train Station Boy',
    'The Schiele Hands of Winter',
    'The Concrete Gallery Runaway',
    'Girl With a Velvet Francis Bacon Smile',
  ],
};

const THEME_OVERRIDES = {};

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function recipeId(name) {
  return `pfp_${slugify(name)}`;
}

function titleCase(slug) {
  return slug
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function buildRecipe(name, categoryId) {
  const slug = slugify(name);
  const override = THEME_OVERRIDES[`pfp_${slug}`] || THEME_OVERRIDES[recipeId(name)] || {};
  const label = titleCase(slug);

  const costume =
    override.costume ||
    `${label.toLowerCase()}-themed collar and shoulder armor with ${categoryId.replace(/_/g, ' ')} motifs along neckline`;
  const primary =
    override.primary ||
    `${label.toLowerCase()} sigil hair ornament glowing at the temple`;
  const secondary =
    override.secondary || `engraved ${slug.replace(/_/g, ' ')} ear cuff with thematic crystal`;
  const micro =
    override.micro ||
    `subtle ${slug.replace(/_/g, ' ')} marking freckles along the cheekbones`;
  const materials =
    override.materials || `forged metal, arcane crystal, ${categoryId.replace(/_/g, ' ')} essence`;
  const background =
    override.background ||
    `${label} realm backdrop with cinematic ${categoryId.replace(/_/g, ' ')} atmosphere and depth haze`;
  const vfx =
    override.vfx ||
    `${label.toLowerCase()} aura particles and prestige energy trails across the cheeks`;
  const additional =
    override.additional ||
    `floating ${label.toLowerCase()} spirit-glyphs and motif echoes framing the portrait`;
  const expression =
    override.expression ||
    `${label} sovereign presence, luminous thematic eyes, commanding fantasy calm`;

  return {
    background: { description: background },
    costume_visible_region_only: { description: costume },
    accessories: {
      primary,
      secondary,
      micro_details: micro,
      material_notes: materials,
    },
    vfx_sfx: { description: vfx },
    additional_elements: { description: additional },
    facial_expression: { description: expression },
  };
}

function appendCharacters(recipes) {
  let added = 0;

  for (const [categoryId, names] of Object.entries(WAVE18_BY_CATEGORY)) {
    const category = recipes.categories.find((entry) => entry.id === categoryId);
    if (!category) throw new Error(`Missing category ${categoryId}`);

    const tierOne = category.collectionTiers.find((tier) => tier.tier === 1);
    if (!tierOne) throw new Error(`Missing tier 1 for ${categoryId}`);

    const existing = new Set((tierOne.styleEdits || []).map((edit) => edit.id));

    for (const name of names) {
      const id = recipeId(name);
      if (existing.has(id)) {
        console.log(`Skip existing ${id}`);
        continue;
      }

      tierOne.styleEdits.push({
        id,
        recipe: buildRecipe(name, categoryId),
      });
      existing.add(id);
      added += 1;
    }
  }

  return added;
}

function updateCategoryAssignments() {
  const libPath = new URL('./collection-recipes-lib.mjs', import.meta.url).pathname;
  let source = fs.readFileSync(libPath, 'utf8');

  for (const [categoryId, names] of Object.entries(WAVE18_BY_CATEGORY)) {
    const waveIds = names.map((name) => recipeId(name));
    const pattern = new RegExp(`${categoryId}:\\s*\\[([\\s\\S]*?)\\],`, 'm');
    const match = source.match(pattern);
    if (!match) throw new Error(`Could not find categoryAssignments entry for ${categoryId}`);

    const existingIds = [...match[1].matchAll(/'([^']+)'/g)].map((entry) => entry[1]);
    const merged = [...existingIds];
    for (const id of waveIds) {
      if (!merged.includes(id)) merged.push(id);
    }

    const formatted = merged.map((id) => `    '${id}',`).join('\n');
    source = source.replace(pattern, `${categoryId}: [\n${formatted}\n  ],`);
  }

  fs.writeFileSync(libPath, source);
}

function main() {
  const recipes = JSON.parse(fs.readFileSync(recipesPath, 'utf8'));
  const added = appendCharacters(recipes);
  fs.writeFileSync(recipesPath, `${JSON.stringify(recipes, null, 2)}\n`);
  updateCategoryAssignments();

  const total = recipes.categories.reduce((sum, category) => {
    const tierOne = (category.collectionTiers || []).find((tier) => tier.tier === 1);
    return sum + (tierOne?.styleEdits?.length || 0);
  }, 0);

  console.log(`Added ${added} wave-18 characters -> ${recipesPath}`);
  console.log(`Collection tier-1 characters: ${total} (${recipes.categories.length} categories)`);
}

main();
