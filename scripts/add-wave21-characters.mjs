#!/usr/bin/env node
/**
 * Adds wave-21 collection characters (50) to collection-recipes.json
 * and updates categoryAssignments in collection-recipes-lib.mjs.
 *
 * Run: node scripts/add-wave21-characters.mjs && npm run sync:gacha
 */

import fs from 'node:fs';
import { categoryMeta, recipesPath } from './collection-recipes-lib.mjs';

const WAVE21_BY_CATEGORY = {
  mythic_beasts: [
    'Portrait of a Chrome-Eyed Burnout Prince',
    'The Burnout Prince of Infinite Color Noise',
    'The Last Romantic in a Synthetic World',
    'The Glitter-Stained Child of the End Times',
    'Portrait of a Child Lost in the Signal',
  ],
  abyssal_depths: [
    'Girl Crying in LED Cathedral Light',
    'The Cathedral Choir Singer With a Panic Disorder',
    'The Glitter Funeral Cathedral Oracle',
    'Portrait of a Cathedral Ghost Raised Online',
    'Boy Sitting Alone Beneath Infinite Neon Heaven',
  ],
  fae_sylvan: [
    'Portrait of a Boy Who Forgot Summer',
    'Girl Standing Under Infinite Advertisement Screens',
    'Girl Beneath the Flickering Pharmacy Lights',
    'Portrait of a Boy Frozen in Digital Summer',
    'Girl With a Heart Full of Television Snow',
  ],
  wild_frontier: [
    'The Last Beautiful Thing in a Food Court',
    'The Dreamcore Prophet of Empty Malls',
    'The Crystal-Covered Grief Wanderer',
    'Boy Beneath the Last Operating Streetlight',
    'The Oversaturated Prophet of Nostalgia',
  ],
  undead_legion: [
    'The Fluorescent Ghost of Suburban Loneliness',
    'Portrait of a Doomscroll Vampire',
    'The Emotional Support Vampire of Apartment 404',
    'Portrait of a Velvet-Eyed Existentialist',
    'The Hyperpop Mourner of Endless Nights',
  ],
  dark_arcane: [
    'Portrait of a Saint Raised by Algorithms',
    'Portrait of a Boy Drowning in Notifications',
    'Portrait of a Girl Who Dreams in Advertisements',
    'The Chrome-Lipped Mourner of Late Capitalism',
    'Portrait of a Hyperreal Loneliness Idol',
  ],
  celestial_orders: [
    'The Dissociating Angel Beneath Neon Ads',
    'The Oversaturated Saint of Emotional Exhaustion',
    'The Convenience Store Angel at 3 A.M.',
    'The Neon Saint of Emotional Buffering',
    'The Oversensory Angel of Modern Isolation',
  ],
  elemental_cosmic: [
    'Girl Wearing Headphones During the Apocalypse',
    'The Glitter Halo Insomniac',
    'Boy Carrying Artificial Sunlight in His Chest',
    'The Neon Angel of Perpetual Overstimulation',
    'The Corecore Saint of Endless Memory',
  ],
  eastern_spirits: [
    'Girl Holding a Dead iPhone Like a Relic',
    'The Hyperconsumerism Shrine Oracle',
    'Portrait of a Boy Raised by the Internet',
    'The Plastic Halo Dreamwalker',
    'Boy With a Thousand Tabs Open in His Mind',
  ],
  brutish_horde: [
    'The Glitter-Covered Doomscroll Prophet',
    'Boy Smiling Through Digital Static Decay',
    'The Mirrorball Saint of Dissociation',
    'Girl Watching Her Reflection Glitch in Real Time',
    'Girl Smiling Through a Nervous Breakdown in HD',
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

  for (const [categoryId, names] of Object.entries(WAVE21_BY_CATEGORY)) {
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

  for (const [categoryId, names] of Object.entries(WAVE21_BY_CATEGORY)) {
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

  console.log(`Added ${added} wave-21 characters -> ${recipesPath}`);
  console.log(`Collection tier-1 characters: ${total} (${recipes.categories.length} categories)`);
}

main();
