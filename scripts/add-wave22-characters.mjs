#!/usr/bin/env node
/**
 * Adds wave-22 collection characters (50) to collection-recipes.json
 * and updates categoryAssignments in collection-recipes-lib.mjs.
 *
 * Run: node scripts/add-wave22-characters.mjs && npm run sync:gacha
 */

import fs from 'node:fs';
import { categoryMeta, recipesPath } from './collection-recipes-lib.mjs';

const WAVE22_BY_CATEGORY = {
  mythic_beasts: [
    'The Cathedral Prince of Perpetual Dissociation',
    'The Last Beautiful Boy at the End of the Feed',
    'The Last Romantic Left in the Recommendation Engine',
    'The Hyperconsumer Prince of Empty Desire',
    'Portrait of a Child Consumed by Aesthetic Noise',
  ],
  abyssal_depths: [
    'Boy Drowning in Artificial Blue Light and Nostalgia',
    'Boy Beneath the Cathedral of Infinite Notifications',
    'The Chrome Cathedral Mourner of Modernity',
    'The Last Cathedral Singer of the Internet Age',
    'Boy Sitting Alone in the Glow of the Final Screen',
  ],
  fae_sylvan: [
    'Girl Rendered in Artificial Sunsets and Memory Loss',
    'Girl Frozen Between Memory and Performance',
    'Portrait of a Girl Who Forgot What Silence Felt Like',
    'Girl Floating Through an Oversaturated Memory Collapse',
    'Girl Looking Beautiful at the End of the World',
  ],
  wild_frontier: [
    'The Last Human Expression Beneath Corporate Neon',
    'Boy Smiling Like a Screenshot From 2014',
    'Girl Wearing Chrome Wings in a Dead Mall',
    'The Infinite Feed Wanderer Beneath Pink Neon Heaven',
    'Portrait of a Boy Framed by Endless Digital Rain',
  ],
  undead_legion: [
    'The Oversaturated Ghost of a Forgotten Timeline',
    'The Fluorescent Mourner Beneath LED Heaven',
    'Portrait of a Digital Vampire Begging to Feel Real',
    'Portrait of a Boy Dissolving Into Television Snow',
    'The Velvet Ghost of Disposable Culture',
  ],
  dark_arcane: [
    'Portrait of a Boy Raised by Autoplay Algorithms',
    'Portrait of a Saint Addicted to Doomscrolling',
    'Portrait of a Girl Who Speaks in Advertisements',
    'The Oversensory Idol of Infinite Consumption',
    'Portrait of a Burnout Idol Smiling in 4K',
  ],
  celestial_orders: [
    'The Angel of Infinite Open Tabs',
    'The Glitter-Drenched Saint of Emotional Lag',
    'The Mirrorball Angel of Late-Night Isolation',
    'The Glitter-Stained Angel of Hyperreality',
    'The Doomscroll Angel Beneath Infinite Screens',
  ],
  elemental_cosmic: [
    'Portrait of a Child Watching the World Buffer Forever',
    'The Corecore Saint of Emotional Fragmentation',
    'Boy Wearing Luxury Fashion During the Apocalypse',
    'The Strobe-Light Saint of Psychological Overload',
    'The Artificial Angel of Emotional Overstimulation',
  ],
  eastern_spirits: [
    'The Hyperpop Oracle of Nervous System Collapse',
    'Portrait of a Dreamer Raised Entirely Online',
    'Girl Holding a Dying Smartphone Like a Prayer Candle',
    'The Crystal-Eyed Oracle of Emotional Compression',
    'Portrait of a Saint Trapped in an Endless Summer Edit',
  ],
  brutish_horde: [
    'Girl Crying Quietly in a Luxury Streetwear Campaign',
    'The Plastic Halo Prophet of Emotional Burnout',
    'The Fluorescent Child of Manufactured Dreams',
    'Boy Crying Softly Inside a Pop Music Video',
    'The Neon Prophet of Synthetic Longing',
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

  for (const [categoryId, names] of Object.entries(WAVE22_BY_CATEGORY)) {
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

  for (const [categoryId, names] of Object.entries(WAVE22_BY_CATEGORY)) {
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

  console.log(`Added ${added} wave-22 characters -> ${recipesPath}`);
  console.log(`Collection tier-1 characters: ${total} (${recipes.categories.length} categories)`);
}

main();
