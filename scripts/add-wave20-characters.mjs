#!/usr/bin/env node
/**
 * Adds wave-20 collection characters (50) to collection-recipes.json
 * and updates categoryAssignments in collection-recipes-lib.mjs.
 *
 * Run: node scripts/add-wave20-characters.mjs && npm run sync:gacha
 */

import fs from 'node:fs';
import { categoryMeta, recipesPath } from './collection-recipes-lib.mjs';

const WAVE20_BY_CATEGORY = {
  mythic_beasts: [
    'The Oversaturated Cathedral Prince',
    'The Glitter-Skinned Convenience Store Prince',
    'The Laser Bloom Vampire Prince',
    'The Hyperluxury Mourning Prince',
    'Portrait of a Maximalist Dream Reaper',
  ],
  abyssal_depths: [
    'Girl Drowning in Candy-Colored Light',
    'The Bubblegum Apocalypse Choir Boy',
    'The Neon Lace Cathedral Singer',
    'Portrait of a Dreamcore Cathedral Child',
    'The Plastic Jewel Ghost Singer',
  ],
  fae_sylvan: [
    'Girl With a Thousand LED Tears',
    'Girl Beneath the Laser Garden Sky',
    'The Oversensory Flower Saint',
    'Girl Wrapped in Infinite Color Noise',
    'Girl Framed in Infinite Neon Petals',
  ],
  wild_frontier: [
    'The Maximalist Shrine Runaway',
    'Portrait of a Prism-Eyed Delinquent',
    'The Plastic Heaven Runaway',
    'The Iridescent Alley Saint',
    'The Chromatic Silk Wanderer',
  ],
  undead_legion: [
    'The Hypercolor Mourning Angel',
    'Portrait of a Mirrorball Vampire',
    'The Rhinestone Cathedral Ghost',
    'Portrait of a Saturated Dream Vampire',
    'Portrait of a Hyperlight Mourner',
  ],
  dark_arcane: [
    'Portrait of a Velvet Hyperpop Witch',
    'The Swarovski Halo Exorcist',
    'The Glitter Vein Dreamwalker',
    'Portrait of a Velvet Static Idol',
    'The Crystal Glitter Shrine Witch',
  ],
  celestial_orders: [
    'Portrait of a Chrome-Eyed Pop Saint',
    'The Candy Plastic Halo Saint',
    'The Chrome Cherub of Midnight',
    'Girl Wearing a Broken Disco Halo',
    'The Opalescent Fever Angel',
  ],
  elemental_cosmic: [
    'The Fluorescent Fever Dreamer',
    'Boy Wrapped in Neon Confetti Static',
    'Boy Holding a Melting Disco Sun',
    'Boy Beneath the Oversaturated Moon',
    'Portrait of a Strobe-Light Saint',
  ],
  eastern_spirits: [
    'The Glitter Flood Oracle',
    'The Candy Glass Oracle',
    'Boy Rendered in Mirror Chrome Tears',
    'Girl With a Digital Prism Heart',
    'The Neon Candy Oracle of Winter',
  ],
  brutish_horde: [
    'Portrait of a Holographic Dream Idol',
    'Boy Painted in Liquid Neon',
    'The Fluorescent Silk Prophet',
    'Portrait of a Pop-Art Cathedral Angel',
    'Boy Painted in Synthetic Sunlight',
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

  for (const [categoryId, names] of Object.entries(WAVE20_BY_CATEGORY)) {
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

  for (const [categoryId, names] of Object.entries(WAVE20_BY_CATEGORY)) {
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

  console.log(`Added ${added} wave-20 characters -> ${recipesPath}`);
  console.log(`Collection tier-1 characters: ${total} (${recipes.categories.length} categories)`);
}

main();
