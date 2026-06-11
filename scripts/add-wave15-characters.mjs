#!/usr/bin/env node
/**
 * Adds wave-15 collection characters (50) to collection-recipes.json
 * and updates categoryAssignments in collection-recipes-lib.mjs.
 *
 * Run: node scripts/add-wave15-characters.mjs && npm run sync:gacha
 */

import fs from 'node:fs';
import { categoryMeta, recipesPath } from './collection-recipes-lib.mjs';

const WAVE15_BY_CATEGORY = {
  mythic_beasts: [
    'Sleepy Koi Cloud Dragon',
    'Marshmallow Fang Tiger Cub',
    'Pocket Dragon Noodle Beast',
    'Tiny Antler Forest Prince',
    'Mochi Tiger Alley King',
  ],
  abyssal_depths: [
    'Jellyfish Dream Bunny',
    'Tiny Leviathan Pool Dragon',
    'Umbrella Duck Rain Spirit',
    'Sakura Koala Spirit',
    'Moonpaw Snow Leopard',
  ],
  fae_sylvan: [
    'Mochi Fox Spirit',
    'Strawberry Horn Forest Deer',
    'Cottonwing Moth Fairy',
    'Dandelion Deer Spirit',
    'Cherry Blossom Otter Witch',
  ],
  wild_frontier: [
    'Moonberry Bunny Yokai',
    'Raincoat Frog Spirit',
    'Frostberry Fox Wanderer',
    'Mint Chocolate Crow Spirit',
    'Cloudtail Wolf Familiar',
  ],
  undead_legion: [
    'Tiny Fang Alley Bat',
    'Blueberry Ghost Cat',
    'Bubblegum Vampire Bat',
    'Cloudy Sheep Dream Eater',
    'Sleepy Bat Shrine Boy',
  ],
  dark_arcane: [
    'Pudding Cat Curse Mage',
    'Bubble Tea Axolotl Witch',
    'Firefly Cat Witch',
    'Jellybean Snake Yokai',
    'Tiny Oni Cat Familiar',
  ],
  celestial_orders: [
    'Cherry Bell Fox Prince',
    'Soft Fang Shark Idol',
    'Peach Soda Axolotl Saint',
    'Mooncake Rabbit Oracle',
    'Galaxy Bunny Moon Saint',
  ],
  elemental_cosmic: [
    'Starry Eyed Owl Familiar',
    'Honey Bee Spellcaster',
    'Lantern Bunny Dreamwalker',
    'Vanilla Cream Alpaca Mage',
    'Starlight Hamster Mage',
  ],
  eastern_spirits: [
    'Lantern Tail Kitsune Pup',
    'Snowpaw Wolf Cub Monk',
    'Peach Blossom Tanuki',
    'Koi Pond Foxgirl',
    'Pocky Red Panda Ronin',
  ],
  brutish_horde: [
    'Cinnamon Roll Sheep Demon',
    'Milk Tea Panda Yokai',
    'Spark Fang Puppy Demon',
    'Snowflake Ferret Exorcist',
    'Sleep Spell Raccoon Monk',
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

  for (const [categoryId, names] of Object.entries(WAVE15_BY_CATEGORY)) {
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

  for (const [categoryId, names] of Object.entries(WAVE15_BY_CATEGORY)) {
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

  console.log(`Added ${added} wave-15 characters -> ${recipesPath}`);
  console.log(`Collection tier-1 characters: ${total} (${recipes.categories.length} categories)`);
}

main();
