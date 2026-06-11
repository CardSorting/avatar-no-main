#!/usr/bin/env node
/**
 * Adds wave-10 collection characters (50) to collection-recipes.json
 * and updates categoryAssignments in collection-recipes-lib.mjs.
 *
 * Run: node scripts/add-wave10-characters.mjs && npm run sync:gacha
 */

import fs from 'node:fs';
import { categoryMeta, recipesPath } from './collection-recipes-lib.mjs';

const WAVE10_BY_CATEGORY = {
  mythic_beasts: [
    'Black Tea Demon Butler Prince',
    'Black Umbrella Thunder Vessel',
    'Moonlit Bridge Chain Fighter',
    'Hollow Crown Academy Rebel',
    'Seven Bells Apocalypse Child',
  ],
  abyssal_depths: [
    'Train Crossing Fate Weaver',
    'Dead Phone Booth Summoner',
    'Empty Aquarium Ocean Prophet',
    'Graveyard Convenience Clerk',
    'Drowning Cathedral Choir Boy',
  ],
  fae_sylvan: [
    'Goldfish Festival Dream Witch',
    'Cat-Eyed Street Shrine Maiden',
    'Red Ribbon Yokai Princess',
    'Koi Pond Spirit Whisperer',
    'Origami Spirit Contract Mage',
  ],
  wild_frontier: [
    'Neon Raincoat Spirit Hunter',
    'White Fox Mask Delinquent',
    'Sleepwalking Blade Prodigy',
    'Sleepless Neon Alley Healer',
    'Sunflower Blade Wanderer',
  ],
  undead_legion: [
    'Lavender Coffin Vampire Idol',
    'Hollow Prayer Bead Wanderer',
    'Antique Camera Ghost Collector',
    'Marble Staircase Vampire Prince',
    'Last Train Home Reaper',
  ],
  dark_arcane: [
    'Vinyl Record Memory Sorcerer',
    'Crimson Chalkboard Curse Girl',
    'Apartment 404 Curse Keeper',
    'Scarlet Thread Fate Sniper',
    'Storm Window Curse Medium',
  ],
  celestial_orders: [
    'Midnight Shrine Bell Exorcist',
    'Broken Wing Honor Student',
    'Rain Prayer Sword Saint',
    'White Noise Dream Idol',
    'Broken Cassette Memory Angel',
  ],
  elemental_cosmic: [
    'Fire Escape Moon Oracle',
    'Rooftop Astronomy Club Esper',
    'Blue Hour Time Freeze Witch',
    'Forgotten Summer Fire Mage',
    'Glass Coffin Ice Empress',
  ],
  eastern_spirits: [
    'Cigarette Smoke Curse Swordsman',
    'Rusted Katana Apartment Ronin',
    'Thunder Alley Bicycle Samurai',
    'Snowstorm Lantern Shrine Boy',
    'Neon Temple Graffiti Monk',
  ],
  brutish_horde: [
    'Crimson Moon Host Club King',
    'Broken Halo Transfer Delinquent',
    'Paper Seal Tattoo Exorcist',
    'Cherry Smoke Phantom Duelist',
    'Windchime Cemetery Medium',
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

  for (const [categoryId, names] of Object.entries(WAVE10_BY_CATEGORY)) {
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

  for (const [categoryId, names] of Object.entries(WAVE10_BY_CATEGORY)) {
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

  console.log(`Added ${added} wave-10 characters -> ${recipesPath}`);
  console.log(`Collection tier-1 characters: ${total} (${recipes.categories.length} categories)`);
}

main();
