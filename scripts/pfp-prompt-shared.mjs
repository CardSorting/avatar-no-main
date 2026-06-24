/**
 * Shared PFP base-edit prompt specs for gacha collection and AnimaDex pipelines.
 */

export const COLLECTION_PROMPT_REVISION = 'base-edit-v2-anima';

/** Gacha collection base stage — anima family (Modal flow match). */
export const COLLECTION_BASE_MODEL =
  process.env.COLLECTION_BASE_MODEL?.trim() || 'anima';

export const COLLECTION_ANIMA_DEFAULTS = {
  steps: 30,
  cfg: 4.5,
  scheduler: 'FlowMatchEuler',
};

/** Admin API params when the collection base model is anima / fwaun / kiwimix. */
export function collectionBaseGenerationParams(modelId = COLLECTION_BASE_MODEL) {
  if (modelId === 'anima' || modelId === 'fwaun' || modelId === 'kiwimix') {
    return { ...COLLECTION_ANIMA_DEFAULTS };
  }
  return {};
}

export const COLLECTION_EDIT_MODEL =
  process.env.COLLECTION_EDIT_MODEL?.trim() ||
  process.env.ANIMADEX_EDIT_MODEL?.trim() ||
  process.env.GEMINI_EDIT_MODEL?.trim() ||
  'google/gemini-2.5-flash-image';

export const BASE_RENDER_SPEC =
  'Polished high-quality anime portrait, soft cel shading and gentle gradients — not thick lineart, sketch, or flat color blocks';

export const BASE_LIVING_SPEC =
  'Living anime character portrait — not a figurine, collectible figure, statue, or sculpture on a stand';

export const BASE_BACKGROUND_SPEC =
  'Background: smooth soft gradient only — no panels, boxes, rectangles, or objects behind the character';

export const BASE_BODY_SPEC =
  'Head-and-shoulders portrait with both shoulders and upper chest in frame — living character, not a figurine or sculpture';

export const BASE_NECK_SPEC =
  'Natural neck connecting head to shoulders — not a mannequin, statue, doll stand, or pedestal mount';

export const BASE_HAIR_SPEC =
  'Natural flowing hair with organic volume and soft strands — no blocky geometric hair shapes or hard rectangular clumps';

export const BASE_OUTFIT_SPEC =
  'Simple casual neckline clothing in character colors only — no armor, horns, or themed costume yet';

export const PFP_FACE_SPEC =
  'Complete anime face with nose, mouth, both eyes, and brows fully rendered — no blank, smooth, or featureless face areas';

export const PFP_COMPOSITION_GUARDS =
  'No full body, no legs, no feet, no hands covering face, no busy background clutter, no cropped forehead, no cut-off chin, no extra faces, no watermark, no text, no oversized accessories over eyes, no mask or visor over face';

export const PFP_NEGATIVE_PROMPT =
  'full body, wide shot, cowboy shot, legs, feet, knees, hips, hands over face, busy background, cluttered composition, dutch angle, cropped forehead, cut off chin, out of frame face, multiple people, duplicate, extra heads, low quality, blurry face, bad anatomy, bad hands, watermark, text, logo, oversized hat covering eyes, mask covering face, sunglasses covering eyes, scene illustration, action pose, environment storytelling, sketch, lineart, unfinished portrait, featureless face, mannequin, blank face, missing mouth, missing nose, faceless, wrong character, different person, generic face';

const PFP_COMPOSITION_VARIANTS = [
  'Centered head-and-shoulders, slight three-quarter angle, eyes locked to viewer, chin slightly lowered.',
  'Front-facing symmetrical avatar, direct eye contact, neutral chin, iconic PFP readability at small size.',
  'Soft three-quarter turn exposing one ear, balanced shoulder line, gaze toward viewer.',
  'Elevated profile-card pose, subtle asymmetry, face dominant in square frame.',
];

const RECIPE_THEME_MOODS = [
  { pattern: /dragon|wyvern|phoenix|griffin|chimera|beast|serpent|hydra/, mood: 'Primal mythic presence with legendary creature motifs suggested subtly in the portrait.' },
  { pattern: /knight|vampire|undead|lich|reaper|shadow|demon/, mood: 'Dark regal gravitas with restrained shadow accents.' },
  { pattern: /fae|fairy|elf|sylvan|nymph|dryad/, mood: 'Ethereal sylvan elegance with organic motifs and soft natural light.' },
  { pattern: /celestial|angel|star|cosmic|astral|lunar/, mood: 'Celestial radiance with starlight accents kept behind the subject.' },
  { pattern: /mech|cyber|neon|tech|synth/, mood: 'Futuristic collector aesthetic with clean neon edge accents, face still natural.' },
  { pattern: /yokai|oni|kitsune|spirit|shrine/, mood: 'Mystic folklore presence with spiritual motifs at the hairline and temples.' },
];

const CATEGORY_CHARACTER_LEAD = {
  mythic_beasts: 'original anime fantasy character with subtle legendary beast-touched features',
  abyssal_depths: 'original anime fantasy character with subtle abyssal sea-touched features',
  fae_sylvan: 'original anime fantasy character with subtle fae sylvan features',
  wild_frontier: 'original anime fantasy character with subtle wild frontier guardian features',
  undead_legion: 'original anime fantasy character with subtle undead legion features',
  dark_arcane: 'original anime fantasy character with subtle dark arcane features',
  celestial_orders: 'original anime fantasy character with subtle celestial order features',
  elemental_cosmic: 'original anime fantasy character with subtle elemental cosmic features',
  eastern_spirits: 'original anime fantasy character with subtle eastern spirit features',
  brutish_horde: 'original anime fantasy character with subtle brutish horde features',
};

export function sentence(line) {
  if (!line) return null;
  const trimmed = line.trim();
  if (!trimmed) return null;
  return trimmed.endsWith('.') ? trimmed : `${trimmed}.`;
}

function stableIndex(seed, modulo) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return modulo > 0 ? hash % modulo : 0;
}

export function stableSeedFromComboId(comboId) {
  return stableIndex(String(comboId), 2_147_483_646) + 1;
}

export function gachaBaseSeedForId(id) {
  return stableSeedFromComboId(`${id}:${COLLECTION_PROMPT_REVISION}`);
}

function pickCompositionVariant(seed) {
  return PFP_COMPOSITION_VARIANTS[stableIndex(seed, PFP_COMPOSITION_VARIANTS.length)];
}

function pickLightingAccent(seed) {
  const accents = [
    'Warm key light with cool rim separation.',
    'Soft diffused beauty light with gentle cheek highlight.',
    'Dramatic cinematic split light with readable shadow side.',
    'Bright collector showcase lighting with clean catchlights in both eyes.',
  ];
  return accents[stableIndex(`${seed}:light`, accents.length)];
}

function recipeThemeMood(recipeId) {
  const id = String(recipeId || '').toLowerCase();
  for (const { pattern, mood } of RECIPE_THEME_MOODS) {
    if (pattern.test(id)) return mood;
  }
  return 'Fantasy collectible avatar presence harmonized with the archetype theme.';
}

function recipePoseAffinity(recipeId) {
  const id = String(recipeId || '').toLowerCase();
  if (/dragon|phoenix|griffin|wyvern|chimera|beast/.test(id)) {
    return 'Pose affinity: slight upward chin angle suggesting legendary creature sovereignty — horns and crown accessories remain below the hairline';
  }
  if (/knight|paladin|vampire|lich/.test(id)) {
    return 'Pose affinity: noble upright posture with squared shoulders — collar details clearly visible at neckline';
  }
  if (/fae|fairy|elf|nymph/.test(id)) {
    return 'Pose affinity: gentle head tilt exposing ear and temple — soft organic asymmetry';
  }
  if (/celestial|angel|star|cosmic/.test(id)) {
    return 'Pose affinity: serene centered gaze with halo depth behind the head — face evenly lit';
  }
  return null;
}

function categoryVariationTone(categoryId, variation) {
  const tones = {
    mythic_beasts: { ascended: 'legendary beast prestige', mythic: 'apex primal transcendence' },
    abyssal_depths: { ascended: 'abyssal deep-sea prestige', mythic: 'leviathan cosmic depth' },
    fae_sylvan: { ascended: 'enchanted fae prestige', mythic: 'ancient sylvan transcendence' },
    celestial_orders: { ascended: 'divine consecrated prestige', mythic: 'seraphic masterwork radiance' },
    eastern_spirits: { ascended: 'spirit folklore prestige', mythic: 'yokai transcendence' },
  };
  const cat = tones[categoryId];
  if (!cat || variation === 'base') return null;
  return cat[variation] ?? null;
}

function baseCompositionBlock(seed) {
  return [
    sentence(`Avatar pose: ${pickCompositionVariant(seed)}`),
    sentence('Head-and-shoulders portrait 1:1, face 45–55% frame height, eyes on upper-third, crisp catchlights'),
    sentence('Crop from mid-chest upward, centered square frame, both shoulders visible, do not crop at the neck'),
    sentence(`Lighting: ${pickLightingAccent(seed)}`),
  ].filter(Boolean);
}

/** Stage 1 category-wide neutral base (batch orchestration). */
export function buildGachaCategoryBasePrompt(categoryId) {
  const lead =
    CATEGORY_CHARACTER_LEAD[categoryId] ||
    'original anime fantasy character with subtle collectible archetype features';
  const seed = `${categoryId}:category-base:${COLLECTION_PROMPT_REVISION}`;

  return [
    sentence('1girl, solo, portrait, upper body, looking at viewer'),
    sentence(`A close-up head-and-shoulders portrait of an ${lead}`),
    sentence(BASE_RENDER_SPEC),
    sentence(BASE_LIVING_SPEC),
    sentence(BASE_BACKGROUND_SPEC),
    sentence(BASE_BODY_SPEC),
    sentence(BASE_NECK_SPEC),
    sentence(BASE_HAIR_SPEC),
    sentence(BASE_OUTFIT_SPEC),
    ...baseCompositionBlock(seed),
    sentence(PFP_FACE_SPEC),
    sentence('Square 1:1 solo avatar portrait, masterpiece, best quality, highly detailed'),
    sentence(PFP_COMPOSITION_GUARDS),
  ]
    .filter(Boolean)
    .join(' ');
}

/** Stage 1 per-archetype neutral base (primary portrait generation). */
export function buildGachaArchetypeBasePrompt({ categoryId, recipeId, seed = '' }) {
  const subject = humanizeRecipeId(recipeId);
  const compositionSeed = seed || `${categoryId}:${recipeId}:${COLLECTION_PROMPT_REVISION}`;

  return [
    sentence('1girl, solo, portrait, upper body, looking at viewer'),
    sentence(
      `A close-up head-and-shoulders portrait of an original anime fantasy character embodying ${subject.toLowerCase()} archetype energy — neutral before costume overlay`,
    ),
    sentence(recipeThemeMood(recipeId)),
    sentence(recipePoseAffinity(recipeId)),
    sentence(BASE_RENDER_SPEC),
    sentence(BASE_LIVING_SPEC),
    sentence(BASE_BACKGROUND_SPEC),
    sentence(BASE_BODY_SPEC),
    sentence(BASE_NECK_SPEC),
    sentence(BASE_HAIR_SPEC),
    sentence(BASE_OUTFIT_SPEC),
    ...baseCompositionBlock(compositionSeed),
    sentence(PFP_FACE_SPEC),
    sentence('Square 1:1 solo avatar portrait, masterpiece, best quality, highly detailed'),
    sentence(PFP_COMPOSITION_GUARDS),
  ]
    .filter(Boolean)
    .join(' ');
}

export function buildGachaBaseNegativePrompt() {
  return [
    PFP_NEGATIVE_PROMPT,
    'heavy costume, armor, pauldrons, horns, crown, themed accessories, elaborate VFX, busy themed background',
    'white rectangle, white box, panel behind head, geometric hair, blocky hair, rectangular hair clumps',
    'floating head, disembodied head, severed neck, no shoulders, cropped shoulders',
    'mannequin, statue, doll stand, pedestal, sculpture base, display stand, figurine, collectible figure, action figure, character figure, bronze sculpture, marble sculpture, on a stand',
    'thick black outlines, flat color blocks, chibi, low detail hair',
  ].join(', ');
}

export function humanizeRecipeId(recipeId) {
  return recipeId
    .replace(/^pfp_/, '')
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function categoryVariationToneForEdit(categoryId, variation) {
  return categoryVariationTone(categoryId, variation);
}
