#!/usr/bin/env node
/**
 * Adds wave-11 collection characters (50) to collection-recipes.json
 * and updates categoryAssignments in collection-recipes-lib.mjs.
 *
 * Run: node scripts/add-wave11-characters.mjs && npm run sync:gacha
 */

import fs from 'node:fs';
import { categoryMeta, recipesPath } from './collection-recipes-lib.mjs';

const WAVE11_BY_CATEGORY = {
  mythic_beasts: [
    'Blue Flame Apartment Yokai',
    'Last Eclipse Sword Vessel',
    'Cherry Blossom Ghost Mechanic',
    'Silver Tooth Fate Gambler',
    'White Rose Gravekeeper Idol',
  ],
  abyssal_depths: [
    'Ocean Hymn Cathedral Oracle',
    'Drowning City Prayer Maiden',
    'White Feather Train Medium',
    'Broken Clocktower Exorcist',
    'Snow Petal Curse Singer',
  ],
  fae_sylvan: [
    'Crimson Sparrow Spirit Vessel',
    'Goldfish Dream Festival Oracle',
    'Cat Shrine Moon Archer',
    'Candlelight Spirit Librarian',
    'Black Silk Fox Bride',
  ],
  wild_frontier: [
    'Dusk Alley Chain Exorcist',
    'Lantern Smoke Alley Wanderer',
    'Black Tide Umbrella Duelist',
    'Neon Crosswalk Spirit Tamer',
    'Moonlit Convenience Store Guardian',
  ],
  undead_legion: [
    'Hollow Violin Cathedral Girl',
    'Velvet Coffin Moon Singer',
    'Frostbite Piano Phantom',
    'Glass-Eyed Dream Reaper',
    'Hollow Staircase Vampire Noble',
  ],
  dark_arcane: [
    'Black Snowfall Curse Prince',
    'Paper Crane Curse Heir',
    'Burned Photograph Love Curse',
    'Firework Ash Curse Child',
    'Antique Doll Blood Alchemist',
  ],
  celestial_orders: [
    'Sleepless Station Platform Saint',
    'Broken Halo Night Cyclist',
    'Midnight Choir Bell Keeper',
    'Neon Fog Alley Saint',
    'Last Summer Shrine Guardian',
  ],
  elemental_cosmic: [
    'Static Prayer Room Esper',
    'Rooftop Cigarette Rain Mage',
    'Empty Poolside Time Traveler',
    'Sunset Rooftop Signal Witch',
    'Rainwater Reflection Sorcerer',
  ],
  eastern_spirits: [
    'Moonflower Funeral Swordswoman',
    'Storm Lantern Fox Ronin',
    'Thunder Window Blade Monk',
    'Red Moon Bicycle Samurai',
    'Seven Winters Ice Ronin',
  ],
  brutish_horde: [
    'Ashen Kimono Memory Witch',
    'Torn Uniform Battle Medium',
    'Crimson Temple Delinquent King',
    'Static-Faced Transfer Student',
    'Scarlet Ink Spirit Painter',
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

  for (const [categoryId, names] of Object.entries(WAVE11_BY_CATEGORY)) {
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

  for (const [categoryId, names] of Object.entries(WAVE11_BY_CATEGORY)) {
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

  console.log(`Added ${added} wave-11 characters -> ${recipesPath}`);
  console.log(`Collection tier-1 characters: ${total} (${recipes.categories.length} categories)`);
}

main();
