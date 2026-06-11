#!/usr/bin/env node
/**
 * Adds wave-9 collection characters (50) to collection-recipes.json
 * and updates categoryAssignments in collection-recipes-lib.mjs.
 *
 * Run: node scripts/add-wave9-characters.mjs && npm run sync:gacha
 */

import fs from 'node:fs';
import { categoryMeta, recipesPath } from './collection-recipes-lib.mjs';

const WAVE9_BY_CATEGORY = {
  mythic_beasts: [
    'Torn Sleeve Battle Prodigy',
    'Cherry Blossom Blade Dancer',
    'Midnight Festival Mask Keeper',
    'Mechanical Heart Transfer Hero',
    'Scarlet Ink Curse Artist',
  ],
  abyssal_depths: [
    'Silent Train Platform Oracle',
    'Black Ocean School Idol',
    'Rain-Soaked Shrine Guardian',
    'Hollow Bell Cathedral Singer',
    'Sleepless City Spirit Medium',
  ],
  fae_sylvan: [
    'Static-Eyed Cat Spirit Host',
    'Forgotten Shrine Fox Vessel',
    'Last Summer Firefly Medium',
    'Dream-Eating Library Witch',
    'Snowfall Lantern Spirit',
  ],
  wild_frontier: [
    'Crimson Rain Umbrella Duelist',
    'Red String Fate Assassin',
    'Empty Classroom Spirit Hunter',
    'Silver Fang Bicycle Courier',
    'Sunflower Field Apocalypse Child',
  ],
  undead_legion: [
    'Neon Cemetery Shrine Maiden',
    'Ash Blossom Phantom Girl',
    'Frostbite Violin Reaper',
    'Velvet Coffin Vampire Heiress',
    'Ghost Train Ticket Collector',
  ],
  dark_arcane: [
    'White Lily Curse Bearer',
    'Black Card Debt Exorcist',
    'Clocktower Grimoire Witch',
    'Golden Thread Curse Weaver',
    'Crimson Envelope Love Curse',
  ],
  celestial_orders: [
    'Broken Halo Transfer Student',
    'Glass Wing Rooftop Angel',
    'Storm Signal Katana Saint',
    'Divine Karaoke Room Idol',
    'Eclipse-Eyed School Guardian',
  ],
  elemental_cosmic: [
    'Thunderstorm Alley Esper',
    'Seven-Day Coma Dreamwalker',
    'Dead Star Astronomy Club Mage',
    'Neon Prayer Room Hacker',
    'Last Wish Meteor Summoner',
  ],
  eastern_spirits: [
    'Moonlit Vending Machine Swordsman',
    'Convenience Store Nightblade',
    'Drowning Moon Ronin',
    'Lantern District Yokai Prince',
    'Paper Charm Street Monk',
  ],
  brutish_horde: [
    'Blue Flame Delinquent Prince',
    'Hollow-Eyed Festival Drummer',
    'Graffiti Seal Spellcaster',
    'Phantom Arcade Coin Master',
    'Blue Rose Duel Academy Knight',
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

  for (const [categoryId, names] of Object.entries(WAVE9_BY_CATEGORY)) {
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

  for (const [categoryId, names] of Object.entries(WAVE9_BY_CATEGORY)) {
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

  console.log(`Added ${added} wave-9 characters -> ${recipesPath}`);
  console.log(`Collection tier-1 characters: ${total} (${recipes.categories.length} categories)`);
}

main();
