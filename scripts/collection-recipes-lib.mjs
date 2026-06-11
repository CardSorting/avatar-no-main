import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const recipesPath = path.join(rootDir, 'scripts/collection-recipes.json');

export const categoryAssignments = {
  mythic_beasts: [
    'pfp_dragon',
    'pfp_phoenix',
    'pfp_griffin',
    'pfp_chimera',
    'pfp_cyber_dragon',
    'pfp_thunder_roc',
    'pfp_venom_serpent',
    'pfp_frost_phoenix',
    'pfp_inferno_titan',
    'pfp_arcane_beast',
    'pfp_ancient_wyvern',
    'pfp_ember_dragon',
    'pfp_magma_beast',
    'pfp_golden_chimera',
    'pfp_divine_beast',
    'pfp_beast_titan_shifter',
    'pfp_cosmic_saiyan_prince',
    'pfp_storm_dragon_vessel',
    'pfp_eclipse_knight',
    'pfp_cosmic_hunter_prince',
    'pfp_spirit_beast_monarch',
    'pfp_titan_core_survivor',
    'pfp_dragon_fang_vanguard',
    'pfp_celestial_beast_rider',
    'pfp_dragon_vessel_emperor',
  ],
  abyssal_depths: [
    'pfp_kraken',
    'pfp_leviathan',
    'pfp_hydra',
    'pfp_mermaid',
    'pfp_siren',
    'pfp_abyssal_serpent',
    'pfp_deep_sea_horror',
    'pfp_ocean_oracle',
    'pfp_sand_wraith',
    'pfp_storm_titan',
    'pfp_abyss_walker',
    'pfp_cosmic_serpent',
    'pfp_abyssal_knight',
    'pfp_coral_leviathan',
    'pfp_rune_serpent',
    'pfp_ice_chain_commander',
    'pfp_one_eyed_owl_hybrid',
    'pfp_hollow_eyed_wanderer',
    'pfp_infernal_devil_hunter',
    'pfp_soul_reaping_captain',
    'pfp_hollow_flame_king',
    'pfp_abyss_rune_monarch',
    'pfp_abyss_watcher_prince',
    'pfp_phantom_rail_traveler',
    'pfp_hollow_star_reaper',
  ],
  fae_sylvan: [
    'pfp_elf',
    'pfp_dark_elf',
    'pfp_fairy',
    'pfp_pixie',
    'pfp_dryad',
    'pfp_ancient_treant',
    'pfp_spirit_deer',
    'pfp_mystic_owl',
    'pfp_wisp_wanderer',
    'pfp_dream_eater',
    'pfp_thorn_beast',
    'pfp_forest_witch',
    'pfp_arcane_raven',
    'pfp_spirit_crow',
    'pfp_dream_sorcerer',
    'pfp_orange_fox_vessel',
    'pfp_spirit_fox_samurai',
    'pfp_demon_fox_shrine_maiden',
    'pfp_divine_tree_sage',
    'pfp_celestial_sailor_guardian',
    'pfp_dream_world_navigator',
    'pfp_white_wolf_clan_heir',
    'pfp_scarlet_moon_empress',
    'pfp_crystal_eyed_oracle',
    'pfp_black_lotus_assassin',
  ],
  wild_frontier: [
    'pfp_forest_guardian',
    'pfp_centaur',
    'pfp_satyr',
    'pfp_harpy',
    'pfp_spirit_wolf',
    'pfp_night_stalker',
    'pfp_moonfang_wolf',
    'pfp_dread_pirate',
    'pfp_shadow_beast',
    'pfp_stormcaller',
    'pfp_dusk_ranger',
    'pfp_phantom_rider',
    'pfp_storm_wolf',
    'pfp_void_hunter',
    'pfp_moonblade_assassin',
    'pfp_straw_hat_dreamer',
    'pfp_pirate_emperor_candidate',
    'pfp_scarlet_sharingan_wanderer',
    'pfp_time_leaping_gang_leader',
    'pfp_blue_lock_striker',
    'pfp_neon_eyed_relic_hunter',
    'pfp_ashen_blade_wanderer',
    'pfp_thunder_fang_mercenary',
    'pfp_arcane_gunner_rebel',
    'pfp_void_signal_hunter',
  ],
  undead_legion: [
    'pfp_vampire',
    'pfp_werewolf',
    'pfp_lich',
    'pfp_skeleton_king',
    'pfp_reaper',
    'pfp_void_reaper',
    'pfp_bone_dragon',
    'pfp_plague_doctor',
    'pfp_ice_revenant',
    'pfp_hollow_king',
    'pfp_spectral_knight',
    'pfp_soul_harvester',
    'pfp_gravekeeper',
    'pfp_plague_revenant',
    'pfp_bone_collector',
    'pfp_masked_ghoul',
    'pfp_hollow_mask_duelist',
    'pfp_death_notebook_strategist',
    'pfp_rune_eyed_vampire',
    'pfp_cursed_finger_host',
    'pfp_spirit_chain_executioner',
    'pfp_crimson_aura_rival',
    'pfp_soul_resonance_fighter',
    'pfp_frost_crown_tyrant',
    'pfp_moonlight_curse_maiden',
  ],
  dark_arcane: [
    'pfp_demon',
    'pfp_necromancer',
    'pfp_warlock',
    'pfp_witch',
    'pfp_shadow_assassin',
    'pfp_blood_knight',
    'pfp_rune_mage',
    'pfp_arcane_scholar',
    'pfp_chaos_sorcerer',
    'pfp_cursed_puppet',
    'pfp_frost_witch',
    'pfp_blood_alchemist',
    'pfp_doom_prophet',
    'pfp_chaos_knight',
    'pfp_hollow_mage',
    'pfp_blindfolded_void_sorcerer',
    'pfp_black_winged_anti_mage',
    'pfp_alchemy_prodigy',
    'pfp_crimson_curse_king',
    'pfp_phantom_troupe_trickster',
    'pfp_black_coat_esper',
    'pfp_demon_blood_vanguard',
    'pfp_shadow_curse_vessel',
    'pfp_blood_pact_sorcerer',
    'pfp_chaos_seal_guardian',
  ],
  celestial_orders: [
    'pfp_angel',
    'pfp_fallen_angel',
    'pfp_seraphim',
    'pfp_paladin',
    'pfp_celestial_knight',
    'pfp_sun_priest',
    'pfp_iron_valkyrie',
    'pfp_astral_knight',
    'pfp_rune_guardian',
    'pfp_divine_sentinel',
    'pfp_crystal_seraph',
    'pfp_silver_valkyrie',
    'pfp_celestial_lion',
    'pfp_eternal_guardian',
    'pfp_cosmic_warden',
    'pfp_moonlit_hashira',
    'pfp_heavenly_restriction_fighter',
    'pfp_black_cloak_exorcist',
    'pfp_sun_breathing_warrior',
    'pfp_flame_alchemist_general',
    'pfp_solar_fist_champion',
    'pfp_divine_card_summoner',
    'pfp_starfall_blade_saint',
    'pfp_golden_halo_berserker',
    'pfp_sunfire_exorcist',
  ],
  elemental_cosmic: [
    'pfp_ice_mage',
    'pfp_fire_mage',
    'pfp_void_walker',
    'pfp_moon_priestess',
    'pfp_cosmic_entity',
    'pfp_frost_giant',
    'pfp_starborn_traveler',
    'pfp_flame_spirit',
    'pfp_time_weaver',
    'pfp_ether_drake',
    'pfp_star_weaver',
    'pfp_frost_drake',
    'pfp_astral_phantom',
    'pfp_ether_spirit',
    'pfp_skybreaker_titan',
    'pfp_dragon_ball_wanderer',
    'pfp_gravity_manipulator',
    'pfp_infinity_eyed_mystic',
    'pfp_mecha_synchron_pilot',
    'pfp_lightning_guild_mage',
    'pfp_gravity_warp_raider',
    'pfp_cosmic_mecha_ace',
    'pfp_eclipse_flame_warrior',
    'pfp_night_pulse_sorcerer',
    'pfp_astral_blade_wanderer',
  ],
  eastern_spirits: [
    'pfp_kitsune',
    'pfp_oni',
    'pfp_yokai',
    'pfp_djinn',
    'pfp_banshee',
    'pfp_ghost_samurai',
    'pfp_celestial_fox',
    'pfp_lunar_beast',
    'pfp_ember_witch',
    'pfp_black_knight',
    'pfp_runebound_monk',
    'pfp_shadow_monk',
    'pfp_spirit_samurai',
    'pfp_shadow_fox',
    'pfp_crimson_oni',
    'pfp_crimson_flame_swordsman',
    'pfp_thunder_breathing_slayer',
    'pfp_shadow_hokage',
    'pfp_demon_marked_ronin',
    'pfp_puppet_thread_assassin',
    'pfp_phantom_blade_butler',
    'pfp_frostfang_duelist',
    'pfp_spirit_blade_ronin',
    'pfp_storm_rune_samurai',
    'pfp_crimson_thread_puppeteer',
  ],
  brutish_horde: [
    'pfp_orc',
    'pfp_goblin',
    'pfp_troll',
    'pfp_minotaur',
    'pfp_gargoyle',
    'pfp_crystal_golem',
    'pfp_obsidian_golem',
    'pfp_infernal_hound',
    'pfp_sun_eater',
    'pfp_primordial_chaos',
    'pfp_titan_forger',
    'pfp_ashen_warrior',
    'pfp_infernal_emperor',
    'pfp_iron_revenant',
    'pfp_night_oracle',
    'pfp_titan_blooded_warrior',
    'pfp_chainsaw_berserker',
    'pfp_dark_tournament_champion',
    'pfp_spirit_gun_detective',
    'pfp_galaxy_patrol_fighter',
    'pfp_infernal_shrine_guardian',
    'pfp_neon_mask_trickster',
    'pfp_iron_demon_commander',
    'pfp_rune_circuit_hacker',
    'pfp_flame_crest_outcast',
  ],
};

export const categoryMeta = {
  mythic_beasts: {
    name: 'Mythic Beasts',
    description: 'Legendary creatures of flame, sky, and primal myth.',
    basePrompt:
      'A close-up portrait of a mythic beast-touched character, epic cinematic lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description:
          'mythic aura surge with particle embers, radiant scale glints, and heat-shimmer prestige glow',
      },
      additional_elements: {
        description: 'floating rune sigils and legendary beast spirit echoes framing the portrait',
      },
      facial_expression: {
        description: 'apex mythic sovereignty, intensified eyes, commanding legendary presence',
      },
    },
  },
  abyssal_depths: {
    name: 'Abyssal Depths',
    description: 'Sea monsters, sirens, and creatures from the crushing deep.',
    basePrompt:
      'A close-up portrait of an abyssal sea-touched character, deep aquatic lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description:
          'bioluminescent depth glow with pressure mist, bubble trails, and tidal light caustics',
      },
      additional_elements: {
        description: 'ancient abyssal currents and deep-sea leviathan shadows in the background',
      },
      facial_expression: {
        description: 'primordial oceanic power, luminous deep-sea eyes, haunting abyssal calm',
      },
    },
  },
  fae_sylvan: {
    name: 'Fae & Sylvan',
    description: 'Elves, fairies, and enchanted forest folk.',
    basePrompt:
      'A close-up portrait of a fae sylvan character, enchanted forest lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'enchanted pollen sparkle, fairy dust trails, and soft woodland magic bloom',
      },
      additional_elements: {
        description: 'blooming spirit flowers and arcane leaf spirals orbiting the temples',
      },
      facial_expression: {
        description: 'timeless fae grace, luminous enchanted eyes, serene magical warmth',
      },
    },
  },
  wild_frontier: {
    name: 'Wild Frontier',
    description: 'Guardians, centaurs, and untamed wilderness spirits.',
    basePrompt:
      'A close-up portrait of a wild frontier character, golden-hour wilderness lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'wind-swept frontier dust, spirit-light motes, and wild aura streaks',
      },
      additional_elements: {
        description: 'ancient standing stones and guardian spirit silhouettes in the mist',
      },
      facial_expression: {
        description: 'untamed guardian resolve, fierce natural eyes, proud wilderness strength',
      },
    },
  },
  undead_legion: {
    name: 'Undead Legion',
    description: 'Vampires, liches, and rulers of the grave.',
    basePrompt:
      'A close-up portrait of an undead legion character, moonlit graveyard lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'soul-fire wisps, necrotic mist, and pale moonlit prestige glow',
      },
      additional_elements: {
        description: 'grave mist spirits and bone crown fragments floating in the dark',
      },
      facial_expression: {
        description: 'eternal undead dominion, soul-lit eyes, cold immortal authority',
      },
    },
  },
  dark_arcane: {
    name: 'Dark Arcane',
    description: 'Demons, warlocks, and shadow magic wielders.',
    basePrompt:
      'A close-up portrait of a dark arcane character, occult rim lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'arcane shadow flames, ritual sigil pulses, and void-energy crackle',
      },
      additional_elements: {
        description: 'floating curse runes and pact-circle geometry behind the shoulders',
      },
      facial_expression: {
        description: 'forbidden arcane mastery, glowing pact eyes, dangerous controlled power',
      },
    },
  },
  celestial_orders: {
    name: 'Celestial Orders',
    description: 'Angels, paladins, and divine knights of light.',
    basePrompt:
      'A close-up portrait of a celestial order character, divine golden lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'holy radiance bloom, feather-light particles, and consecrated light beams',
      },
      additional_elements: {
        description: 'halo fragments and choir-light pillars ascending behind the head',
      },
      facial_expression: {
        description: 'divine consecrated resolve, radiant sanctified eyes, noble holy calm',
      },
    },
  },
  elemental_cosmic: {
    name: 'Elemental & Cosmic',
    description: 'Mages, void walkers, and cosmic entities.',
    basePrompt:
      'A close-up portrait of an elemental cosmic character, prismatic astral lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'elemental storm fusion, gravitational lens shimmer, and starburst particles',
      },
      additional_elements: {
        description: 'orbiting micro-planets, spell-glyphs, and nebula halo rings',
      },
      facial_expression: {
        description: 'cosmic elemental transcendence, galaxy-filled eyes, infinite calm power',
      },
    },
  },
  eastern_spirits: {
    name: 'Eastern Spirits',
    description: 'Kitsune, oni, yokai, and desert djinn.',
    basePrompt:
      'A close-up portrait of an eastern spirit character, lantern-lit twilight, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'spirit flame trails, paper-talisman sparks, and supernatural mist swirl',
      },
      additional_elements: {
        description: 'torii silhouettes, floating ofuda, and spirit mask echoes in the fog',
      },
      facial_expression: {
        description: 'otherworldly spirit charisma, supernatural glowing eyes, enigmatic poise',
      },
    },
  },
  brutish_horde: {
    name: 'Brutish Horde',
    description: 'Orcs, goblins, trolls, and stone gargoyles.',
    basePrompt:
      'A close-up portrait of a brutish horde character, harsh battle lighting, detailed digital art style, sharp focus on face, premium PFP composition',
    ascended: {
      vfx_sfx: {
        description: 'battle dust bursts, war paint glow, and iron-forged ember sparks',
      },
      additional_elements: {
        description: 'cracked stone ruins and war-banner shadows in the background haze',
      },
      facial_expression: {
        description: 'brutal warlord intensity, battle-hardened eyes, savage triumphant glare',
      },
    },
  },
};

export function section(label, value) {
  if (!value) return null;
  if (typeof value.description === 'string') return `${label}: ${value.description}`;
  const parts = Object.values(value).flatMap((entry) => {
    if (typeof entry === 'string') return [entry];
    if (entry && typeof entry.description === 'string') return [entry.description];
    return [];
  });
  return parts.length ? `${label}: ${parts.join(', ')}` : null;
}

export function recipeToPrompt(id, recipe) {
  return [
    `Transform this portrait into ${id} PFP style. Preserve face identity, bone structure, and pose from the base image.`,
    section('Background', recipe.background),
    section('Costume', recipe.costume_visible_region_only),
    section('Accessories', recipe.accessories),
    section('VFX', recipe.vfx_sfx),
    section('Additional elements', recipe.additional_elements),
    section('Facial expression', recipe.facial_expression),
  ]
    .filter(Boolean)
    .join(' ');
}

export function loadRecipes(filePath = recipesPath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

export function flattenStyleEdits(recipes) {
  if (Array.isArray(recipes.categories)) {
    return recipes.categories.flatMap((category) => category.styleEdits || []);
  }
  return recipes.styleEdits || [];
}

export function listCategories(recipes) {
  if (!Array.isArray(recipes.categories)) return [];
  return recipes.categories.map((category) => {
    const tierOne = (category.collectionTiers || []).find((tier) => tier.tier === 1);
    return {
      id: category.id,
      name: category.name,
      description: category.description,
      styleEditCount: (category.styleEdits || tierOne?.styleEdits || []).length,
      tierCount: (category.collectionTiers || []).length,
    };
  });
}

function resolveStyleEdit(edit) {
  if (edit.prompt) return edit;
  if (edit.recipe) {
    return { id: edit.id, prompt: recipeToPrompt(edit.id, edit.recipe), recipe: edit.recipe };
  }
  return edit;
}

export function buildCategorySpec(recipes, categoryId) {
  const category = (recipes.categories || []).find((entry) => entry.id === categoryId);
  if (!category) {
    throw new Error(`Unknown collection category: ${categoryId}`);
  }

  const spec = {
    prompt:
      process.env.COLLECTION_BASE_PROMPT ||
      category.basePrompt ||
      recipes.basePrompt ||
      'A close-up portrait of a fantasy character, cinematic lighting, detailed digital art style',
    model: process.env.BATCH_MODEL || recipes.model || 'google/gemini-2.5-flash-image',
    category: category.id,
    categoryName: category.name,
  };

  if (Array.isArray(category.collectionTiers) && category.collectionTiers.length > 0) {
    spec.collectionTiers = category.collectionTiers.map((tier) => ({
      ...tier,
      styleEdits: (tier.styleEdits || []).map(resolveStyleEdit),
    }));
    return spec;
  }

  spec.styleEdits = (category.styleEdits || []).map(resolveStyleEdit);
  return spec;
}

export function buildSpecs(recipes, { categoryId } = {}) {
  const selected =
    categoryId && categoryId !== 'all'
      ? [categoryId]
      : (recipes.categories || []).map((category) => category.id);

  if (selected.length === 0) {
    const legacyEdits = (recipes.styleEdits || []).map(resolveStyleEdit);
    if (legacyEdits.length === 0) return [];
    return [
      {
        prompt:
          process.env.COLLECTION_BASE_PROMPT ||
          recipes.basePrompt ||
          'A close-up portrait of a fantasy character, cinematic lighting, detailed digital art style',
        model: process.env.BATCH_MODEL || recipes.model || 'google/gemini-2.5-flash-image',
        styleEdits: legacyEdits,
      },
    ];
  }

  return selected.map((id) => buildCategorySpec(recipes, id));
}
