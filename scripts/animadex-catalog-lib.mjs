import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeRecipeLayers, recipePromptSections } from './collection-recipes-lib.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const animadexRoot = path.join(rootDir, 'collection/animadex');
export const dataDir = path.join(animadexRoot, 'data');
export const recipesDir = path.join(animadexRoot, 'recipes');
export const mediaDir = path.join(animadexRoot, 'media');
export const basesDir = path.join(animadexRoot, 'bases');
export const combinationsPath = path.join(animadexRoot, 'combinations.json');
export const manifestPath = path.join(animadexRoot, 'manifest.json');

export const defaultSamplesDir = path.resolve(rootDir, '../AnimaDex-main/samples');

export const HAIR_COLOR_TAGS = new Set([
  'aqua hair', 'black hair', 'blonde hair', 'blue hair', 'brown hair',
  'dark blue hair', 'gradient hair', 'green hair', 'grey hair',
  'light blue hair', 'light brown hair', 'light green hair',
  'light purple hair', 'multicolored hair', 'orange hair', 'pink hair',
  'purple hair', 'red hair', 'silver hair', 'streaked hair', 'two-tone hair',
  'white hair',
]);

export const HAIR_LENGTH_TAGS = new Set([
  'very short hair', 'short hair', 'medium hair', 'long hair', 'very long hair', 'absurdly long hair',
]);

export const EYE_COLOR_TAGS = new Set([
  'aqua eyes', 'black eyes', 'blue eyes', 'brown eyes', 'gradient eyes',
  'green eyes', 'grey eyes', 'multicolored eyes', 'orange eyes',
  'pink eyes', 'purple eyes', 'red eyes', 'two-tone eyes', 'yellow eyes',
]);

export const GENDER_TAGS = new Set(['1boy', '1girl', '1other', 'no humans']);

export const HAIRSTYLE_TAGS = new Set([
  'twintails', 'ponytail', 'side ponytail', 'hair bun', 'double bun', 'braid',
  'single braid', 'twin braids', 'short ponytail', 'low twintails', 'drill hair',
  'hime cut', 'bob cut', 'bangs', 'blunt bangs', 'hair between eyes', 'ahoge',
  'hair ornament', 'hair bow', 'hair tubes', 'hairclip',
]);

export const PFP_VISIBLE_TAG_FACETS = new Set([
  ...HAIR_COLOR_TAGS,
  ...HAIR_LENGTH_TAGS,
  ...EYE_COLOR_TAGS,
  ...GENDER_TAGS,
  ...HAIRSTYLE_TAGS,
]);

export const EXCLUDED_WORDS = new Set([
  'penis', 'penises', 'pussy', 'vagina', 'vaginal', 'clitoris', 'clit',
  'anus', 'anal', 'testicles', 'testicle', 'nipple', 'nipples',
  'areola', 'areolae', 'pubic', 'foreskin', 'scrotum', 'labia',
  'cameltoe', 'perineum', 'nude', 'naked', 'topless', 'bottomless',
  'sex', 'fellatio', 'cunnilingus', 'blowjob', 'handjob', 'footjob',
  'paizuri', 'masturbation', 'masturbating', 'intercourse',
  'penetration', 'penetrated', 'deepthroat', 'irrumatio', 'fingering',
  'insertion', 'groping', 'humping', 'cum', 'cumdrip', 'ejaculation',
  'ejaculating', 'semen', 'precum', 'squirting', 'creampie', 'bukkake',
  'orgasm', 'erection', 'futanari', 'dildo', 'vibrator', 'ahegao',
  'gangbang', 'threesome', 'orgy', 'rape', 'bestiality', 'uncensored',
]);

export const ANIMA_MODEL = 'anima';
export const ANIMA_FLOW_DEFAULTS = { steps: 30, cfg: 4.5, scheduler: 'FlowMatchEuler' };

/** Bump when prompt structure changes so admin API idempotency does not return stale images. */
export const PROMPT_REVISION = 'base-edit-v5';

export const ANIMADEX_EDIT_MODEL =
  process.env.ANIMADEX_EDIT_MODEL?.trim() || 'google/gemini-2.5-flash-image';

export const ANIMADEX_BASE_MODEL =
  process.env.ANIMADEX_BASE_MODEL?.trim() || 'wai-illustrious';

export const VARIATION_LABELS = {
  base: 'Standard',
  ascended: 'Ascended',
  mythic: 'Mythic',
};

/** Per-tier framing and prestige language layered on top of base composition. */
export const VARIATION_FRAMING = {
  base: 'Standard collectible PFP tier, clean face-forward presentation, restrained VFX, accessories clearly readable, single focal accessory emphasis.',
  ascended:
    'Ascended prestige PFP tier, elevated rim lighting on hair and shoulders, injected prestige accessory and VFX accents, richer costume embroidery and jewel gleam, still unobstructed face.',
  mythic:
    'Mythic masterwork PFP tier, transcendent aura halo, prestige accessory constellation, signature spirit motifs orbiting the temples, intensified eyes and prismatic highlights, maximum prestige — face remains centered and fully visible.',
};

export const VARIATION_POSE_HINT = {
  base: 'Stable collector pose, minimal head movement, maximum face clarity for profile-picture use.',
  ascended: 'Subtle prestige lift, chin raised slightly, confident heroic presence without breaking symmetry.',
  mythic: 'Regal transcendence pose, serene commanding power, luminous eyes, iconic silhouette at thumbnail scale.',
};

export const VARIATION_CAMERA = {
  base: '85mm portrait lens, f/2.8, shallow depth of field, creamy bokeh behind shoulders.',
  ascended:
    '85mm portrait lens, prestige bokeh orbs, elevated rim glow on hair edges, collector showcase depth.',
  mythic:
    'Cinematic portrait lens, ethereal depth haze, signature aura framing the silhouette without cropping the face.',
};

export const PFP_FRAMING_SPEC = [
  'Tight bust crop from mid-chest upward, centered in square 1:1 frame.',
  'Face occupies 45–55% of frame height, eyes on upper-third line.',
  'Shoulders form a gentle triangle base; do not crop at the neck.',
  'Silhouette must read clearly at 64px avatar icon size.',
  'Key light on face, soft rim on hair, gentle fill on shadow side.',
  'Profile-picture composition: Discord/Twitter avatar readability, single subject, no environmental storytelling.',
];

export const PFP_COMPOSITION_VARIANTS = [
  'Centered head-and-shoulders, slight three-quarter angle, eyes locked to viewer, chin slightly lowered.',
  'Front-facing symmetrical avatar, direct eye contact, neutral chin, iconic PFP readability at small size.',
  'Soft heroic three-quarter portrait, shoulders squared to camera, face brightly key-lit, clean silhouette.',
  'Collector showcase angle, gentle turn toward key light, expressive eyes dominant, minimal cheek shadow.',
  'Premium profile-card pose, subtle head tilt, earrings and temple accessories visible, balanced negative space.',
  'NFT avatar classic framing, face forward with soft shoulder drop, crisp eye catchlights, uncluttered backdrop.',
];

export const PFP_COMPOSITION_ASCENDED = [
  'Ascended collector angle, three-quarter prestige turn, shoulders proud, eyes luminous with catchlights.',
  'Premium showcase portrait, gentle chin lift, temple accessories and hair ornaments clearly visible.',
  'Heroic avatar framing, squared shoulders, confident gaze, rim-lit hair with clean face shadows.',
  'Elevated profile-card pose, subtle asymmetry, ear and cheek accessories balanced, face dominant.',
];

export const PFP_COMPOSITION_MYTHIC = [
  'Mythic masterwork portrait, regal three-quarter angle, transcendent eye glow, aura behind shoulders only.',
  'Legendary avatar showcase, symmetrical face with orbital spirit accents at temples, chin level and commanding.',
  'Transcendent collector pose, soft head tilt, prismatic rim light on hair, face fully unobstructed.',
  'Divine profile-picture framing, centered eyes, mythic halo as backdrop depth, shoulders as stable base.',
];

/** Condensed PFP composition brief — merges framing, gaze, focal stack, contrast, silhouette, backdrop. */
export const PFP_COMPOSITION_BRIEF = {
  base: 'PFP bust 1:1, face 45–55% height, eyes on upper-third with crisp catchlights, priority eyes→face→accessory→costume→VFX→BG, face is brightest element, clean 64px silhouette, single-layer soft backdrop',
  ascended:
    'PFP bust 1:1, prestige rim-lit hair and shoulders, eyes luminous with catchlights, priority eyes→face→jewelry→costume→VFX→BG, elevated silhouette on bokeh, two-layer backdrop with spirit motifs behind shoulders only',
  mythic:
    'PFP bust 1:1, transcendent prismatic rim contour, commanding eyes fully visible, priority eyes→face→accessory constellation→costume→aura→BG, legendary 64px silhouette, cinematic haze with orbital accents at frame edges never crossing face',
};

export const PFP_FACE_SPEC =
  'Complete anime face with nose, mouth, both eyes, and brows fully rendered — no blank, smooth, or featureless face areas';

export const BASE_BACKGROUND_SPEC =
  'Background: smooth soft gradient only — no panels, boxes, rectangles, or objects behind the character';

export const BASE_BODY_SPEC =
  'Head-and-shoulders portrait with both shoulders and upper chest in frame — living character, not a figurine or sculpture';

export const BASE_HAIR_SPEC =
  'Natural flowing hair with organic volume and soft strands — no blocky geometric hair shapes or hard rectangular clumps';

export const BASE_RENDER_SPEC =
  'Polished high-quality anime portrait, soft cel shading and gentle gradients — not thick lineart, sketch, or flat color blocks';

export const BASE_NECK_SPEC =
  'Natural neck connecting head to shoulders — not a mannequin, statue, doll stand, or pedestal mount';

export const BASE_LIVING_SPEC =
  'Living anime character portrait — not a figurine, collectible figure, statue, or sculpture on a stand';

export const BASE_OUTFIT_SPEC =
  'Simple casual neckline clothing in character colors only — no armor, horns, or themed costume yet';

export const PFP_RENDER_SPEC = BASE_RENDER_SPEC;

export const PFP_COMPOSITION_CORE =
  'Square 1:1 premium avatar PFP, profile picture, avatar icon, solo, head and shoulders only, neckline-up costume, sharp focus on eyes and face, soft depth-of-field background, masterpiece, best quality, highly detailed';

export const PFP_COMPOSITION_GUARDS =
  'No full body, no legs, no feet, no hands covering face, no busy background clutter, no cropped forehead, no cut-off chin, no extra faces, no watermark, no text, no oversized accessories over eyes, no mask or visor over face';

export const PFP_NEGATIVE_PROMPT =
  'full body, wide shot, cowboy shot, legs, feet, knees, hips, hands over face, busy background, cluttered composition, dutch angle, cropped forehead, cut off chin, out of frame face, multiple people, duplicate, extra heads, low quality, blurry face, bad anatomy, bad hands, watermark, text, logo, oversized hat covering eyes, mask covering face, sunglasses covering eyes, scene illustration, action pose, environment storytelling, sketch, lineart, unfinished portrait, featureless face, mannequin, blank face, missing mouth, missing nose, faceless, wrong character, different person, generic face';

export const RECIPE_THEME_MOODS = [
  { pattern: /dragon|wyvern|phoenix|griffin|chimera|beast|serpent|hydra/, mood: 'Primal mythic presence with legendary creature motifs framing the portrait.' },
  { pattern: /knight|vampire|undead|lich|reaper|shadow|demon/, mood: 'Dark regal gravitas with gothic prestige and restrained shadow accents.' },
  { pattern: /fae|fairy|elf|sylvan|nymph|dryad/, mood: 'Ethereal sylvan elegance with organic motifs and soft natural light.' },
  { pattern: /celestial|angel|star|cosmic|astral|lunar/, mood: 'Celestial radiance with starlight accents kept behind the subject.' },
  { pattern: /mech|cyber|neon|tech|synth/, mood: 'Futuristic collector aesthetic with clean neon edge accents, face still natural.' },
  { pattern: /yokai|oni|kitsune|spirit|shrine/, mood: 'Mystic folklore presence with spiritual motifs at the hairline and temples.' },
];

export function slugToDisplay(slug) {
  return slug.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

export function displayTrigger(character, copyright) {
  const name = slugToDisplay(character);
  const series = slugToDisplay(copyright);
  return `${name}, ${series}`;
}

export function danbooruUrl(tag, category = 'posts') {
  const encoded = encodeURIComponent(tag).replace(/%28/g, '(').replace(/%29/g, ')');
  return `https://danbooru.donmai.us/${category}?tags=${encoded}`;
}

export function parseCsv(text) {
  const rows = [];
  let i = 0;
  const len = text.length;

  function readField() {
    let value = '';
    if (text[i] === '"') {
      i += 1;
      while (i < len) {
        if (text[i] === '"') {
          if (text[i + 1] === '"') {
            value += '"';
            i += 2;
          } else {
            i += 1;
            break;
          }
        } else {
          value += text[i];
          i += 1;
        }
      }
      if (text[i] === ',') i += 1;
      return value;
    }
    while (i < len && text[i] !== ',' && text[i] !== '\n' && text[i] !== '\r') {
      value += text[i];
      i += 1;
    }
    if (text[i] === ',') i += 1;
    return value;
  }

  while (i < len && (text[i] === '\n' || text[i] === '\r')) i += 1;
  const headers = [];
  while (i < len && text[i] !== '\n' && text[i] !== '\r') {
    headers.push(readField().trim());
  }
  if (text[i] === '\r') i += 1;
  if (text[i] === '\n') i += 1;

  while (i < len) {
    while (i < len && (text[i] === '\n' || text[i] === '\r')) i += 1;
    if (i >= len) break;
    const row = {};
    for (const header of headers) {
      row[header] = readField().trim();
    }
    if (Object.values(row).some((v) => v)) rows.push(row);
    if (text[i - 1] !== '\n' && text[i - 1] !== '\r') {
      while (i < len && text[i] !== '\n' && text[i] !== '\r') i += 1;
    }
    if (text[i] === '\r') i += 1;
    if (text[i] === '\n') i += 1;
  }
  return rows;
}

export function escapeCsv(value) {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function writeCsv(filePath, headers, rows) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsv(row[h] ?? '')).join(','));
  }
  fs.writeFileSync(filePath, `${lines.join('\n')}\n`, 'utf8');
}

export function loadCharacters(filePath = path.join(dataDir, 'characters.csv')) {
  if (!fs.existsSync(filePath)) return [];
  return parseCsv(fs.readFileSync(filePath, 'utf8')).map(normalizeCharacterRow);
}

export function loadArtists(filePath = path.join(dataDir, 'artists.csv')) {
  if (!fs.existsSync(filePath)) return [];
  return parseCsv(fs.readFileSync(filePath, 'utf8')).map(normalizeArtistRow);
}

export function normalizeCharacterRow(row) {
  const character = row.character?.trim();
  const copyright = row.copyright?.trim() || 'original';
  const trigger = row.trigger?.trim() || displayTrigger(character, copyright);
  const coreTags = row.core_tags?.trim() || '';
  return {
    character,
    copyright,
    trigger,
    core_tags: coreTags,
    count: Number(row.count) || 0,
    url: row.url?.trim() || danbooruUrl(character),
  };
}

export function normalizeArtistRow(row) {
  const artist = row.artist?.trim();
  const trigger = row.trigger?.trim() || slugToDisplay(artist);
  return {
    artist,
    trigger,
    count: Number(row.count) || 0,
    url: row.url?.trim() || danbooruUrl(artist, 'posts'),
  };
}

export function sanitizeTags(tagString) {
  const kept = [];
  for (const tag of tagString.split(',')) {
    const trimmed = tag.trim();
    if (!trimmed) continue;
    const words = trimmed.toLowerCase().match(/[a-z]+/g) ?? [];
    if (words.some((w) => EXCLUDED_WORDS.has(w))) continue;
    kept.push(trimmed);
  }
  return kept.join(', ');
}

/** Extract PFP-relevant identity locks from Danbooru core tags. */
export function extractIdentityLocks(coreTags) {
  const locks = {
    gender: '',
    hairColor: '',
    hairLength: '',
    hairstyle: [],
    eyes: [],
  };

  for (const raw of String(coreTags || '').split(',')) {
    const tag = raw.trim().toLowerCase();
    if (!tag) continue;
    if (GENDER_TAGS.has(tag)) locks.gender = tag;
    else if (HAIR_COLOR_TAGS.has(tag)) locks.hairColor = tag;
    else if (HAIR_LENGTH_TAGS.has(tag)) locks.hairLength = tag;
    else if (EYE_COLOR_TAGS.has(tag) && !locks.eyes.includes(tag)) locks.eyes.push(tag);
    else if (HAIRSTYLE_TAGS.has(tag) && !locks.hairstyle.includes(tag)) locks.hairstyle.push(tag);
  }

  return {
    ...locks,
    eyes: locks.eyes.join(', '),
    hairstyle: locks.hairstyle.join(', '),
    summary() {
      return [
        locks.gender,
        locks.hairColor,
        locks.hairLength,
        locks.hairstyle.join(', '),
        locks.eyes.join(', '),
      ]
        .filter(Boolean)
        .join(', ');
    },
  };
}

export function buildCharacterAnchor(character) {
  const core = sanitizeTags(character.core_tags || '');
  const locks = extractIdentityLocks(core);
  const name = slugToDisplay(character.character);
  const series = slugToDisplay(character.copyright);
  const parts = [
    `Portrait of ${character.trigger}, danbooru character ${name} from ${series}`,
    'Must be the same recognizable character — not a generic face, mannequin, or different person',
  ];

  const lockLine = locks.summary();
  if (lockLine) parts.push(`Locked identity: ${lockLine}`);
  if (core) parts.push(`Character tags: ${core}`);

  return parts.join('. ');
}

export function buildCharacterReinforcement(character, recipeId = '') {
  const name = slugToDisplay(character.character);
  const recipeNote = recipeId ? ` — recipe ${recipeId} is costume and accessory overlay only` : '';
  return `Identity lock: face and hair must read as ${name} at thumbnail size${recipeNote}`;
}

/** Danbooru slug form for @artist tags (underscores, not spaced display names). */
export function formatArtistTag(artist) {
  const slug = String(artist.artist || artist.trigger || '')
    .trim()
    .replace(/\s+/g, '_');
  return `@${slug}`;
}

export function pickCoreTags(relatedGeneralTags, limit = 8) {
  const facetTags = new Set([...HAIR_COLOR_TAGS, ...HAIR_LENGTH_TAGS, ...EYE_COLOR_TAGS, ...GENDER_TAGS]);
  const picked = [];
  const sorted = [...relatedGeneralTags]
    .filter((entry) => facetTags.has(entry.tag.name.replace(/_/g, ' ')))
    .sort((a, b) => (b.frequency ?? b.overlap_coefficient ?? 0) - (a.frequency ?? a.overlap_coefficient ?? 0));

  const usedHairColors = new Set();
  const usedEyeColors = new Set();

  for (const entry of sorted) {
    const name = entry.tag.name.replace(/_/g, ' ');
    if (HAIR_COLOR_TAGS.has(name)) {
      if (usedHairColors.size >= 1) continue;
      usedHairColors.add(name);
    }
    if (EYE_COLOR_TAGS.has(name)) {
      if (usedEyeColors.size >= 1) continue;
      usedEyeColors.add(name);
    }
    if (!picked.includes(name)) picked.push(name);
    if (picked.length >= limit) break;
  }

  if (!picked.some((t) => GENDER_TAGS.has(t))) {
    const gender = sorted.find((e) => GENDER_TAGS.has(e.tag.name.replace(/_/g, ' ')));
    if (gender) picked.unshift(gender.tag.name.replace(/_/g, ' '));
  }
  return picked.join(', ');
}

function stableIndex(seed, modulo) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return modulo > 0 ? hash % modulo : 0;
}

/** Deterministic diffusion seed per combo — varies by character×artist×recipe×variation. */
export function stableSeedFromComboId(comboId) {
  return stableIndex(String(comboId), 2_147_483_646) + 1;
}

export function pickCompositionVariant(seed, variation = 'base') {
  const pools = {
    base: PFP_COMPOSITION_VARIANTS,
    ascended: PFP_COMPOSITION_ASCENDED,
    mythic: PFP_COMPOSITION_MYTHIC,
  };
  const pool = pools[variation] ?? PFP_COMPOSITION_VARIANTS;
  return pool[stableIndex(seed, pool.length)];
}

export function pickLightingAccent(seed, variation = 'base') {
  const baseAccents = [
    'Warm key light with cool rim separation.',
    'Soft diffused beauty light with gentle cheek highlight.',
    'Dramatic cinematic split light with readable shadow side.',
    'Bright collector showcase lighting with clean catchlights in both eyes.',
  ];
  const ascendedAccents = [
    'Prestige rim lighting with warm key and cool hair-edge separation.',
    'Elevated beauty dish light with jewel-tone catchlights in both eyes.',
    'Collector showcase split light with luminous cheek and temple highlights.',
  ];
  const mythicAccents = [
    'Transcendent dual-tone lighting: warm face key, prismatic rim on hair and shoulders.',
    'Mythic halo backlight with soft frontal fill keeping facial features crisp.',
    'Cinematic god-ray accents behind shoulders only, face evenly key-lit.',
  ];
  const accents =
    variation === 'mythic'
      ? mythicAccents
      : variation === 'ascended'
        ? ascendedAccents
        : baseAccents;
  return accents[stableIndex(`${seed}:light`, accents.length)];
}

function inferSubjectFraming(coreTags) {
  const tags = String(coreTags || '').toLowerCase();
  if (/\b1boy\b/.test(tags)) {
    return 'Masculine portrait framing: slightly broader shoulder triangle, defined jawline, clean neckline.';
  }
  if (/\b1girl\b/.test(tags)) {
    return 'Feminine portrait framing: graceful neckline, balanced shoulder slope, expressive eyes dominant.';
  }
  return 'Balanced portrait framing matched to the character design and gender presentation.';
}

function recipeThemeMood(recipeId) {
  const id = String(recipeId || '').toLowerCase();
  for (const { pattern, mood } of RECIPE_THEME_MOODS) {
    if (pattern.test(id)) return mood;
  }
  return 'Fantasy collectible avatar presence harmonized with the recipe theme.';
}

export function variationGenParams(variation = 'base') {
  switch (variation) {
    case 'ascended':
      return { steps: 32, cfg: 4.75, scheduler: 'FlowMatchEuler' };
    case 'mythic':
      return { steps: 36, cfg: 5.0, scheduler: 'FlowMatchEuler' };
    default:
      return { ...ANIMA_FLOW_DEFAULTS };
  }
}

function inferHairAccessoryHint(coreTags) {
  const tags = String(coreTags || '').toLowerCase();
  if (/twintails|long hair|very long hair|hair ornament/.test(tags)) {
    return 'Hair integration: temple pins, crowns, and horn pieces nest into the existing hairstyle mass — never floating disconnected from hair volume';
  }
  if (/short hair|bob|pixie/.test(tags)) {
    return 'Hair integration: compact hairstyle — keep temple and ear accessories tight to the head with minimal vertical extension';
  }
  return null;
}

function recipePoseAffinity(recipeId) {
  const id = String(recipeId || '').toLowerCase();
  if (/dragon|phoenix|griffin|wyvern|chimera|beast/.test(id)) {
    return 'Pose affinity: slight upward chin angle suggesting legendary creature sovereignty — horns and crown accessories remain below the hairline';
  }
  if (/knight|paladin|vampire|lich/.test(id)) {
    return 'Pose affinity: noble upright posture with squared shoulders — collar and pauldron costume details clearly visible';
  }
  if (/fae|fairy|elf|nymph/.test(id)) {
    return 'Pose affinity: gentle head tilt exposing ear and temple accessories — soft organic asymmetry';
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

function buildBaseCompositionBlock({ seed, variation, coreTags }) {
  return [
    sentence(`Avatar pose: ${pickCompositionVariant(seed, variation)}`),
    sentence(`Camera: ${VARIATION_CAMERA[variation] || VARIATION_CAMERA.base}`),
    sentence('Head-and-shoulders portrait 1:1, face 45–55% frame height, eyes on upper-third, crisp catchlights'),
    sentence(
      'Crop from mid-chest upward, centered square frame, both shoulders visible, do not crop at the neck',
    ),
    sentence(inferSubjectFraming(coreTags)),
    sentence(`Lighting: ${pickLightingAccent(seed, variation)}`),
  ].filter(Boolean);
}

function buildCompositionBlock({ seed, variation, coreTags, recipeId, categoryId }) {
  const tone = categoryVariationTone(categoryId, variation);
  return [
    ...buildBaseCompositionBlock({ seed, variation, coreTags }),
    sentence(recipePoseAffinity(recipeId)),
    sentence(recipeThemeMood(recipeId)),
    tone ? sentence(`${tone} category tone`) : null,
  ].filter(Boolean);
}

/** Compact danbooru tag lead for anima — highest weight at prompt start. */
export function buildDanbooruTagLead(character) {
  const core = sanitizeTags(character.core_tags || '');
  const locks = extractIdentityLocks(core);
  const name = character.trigger.split(',')[0].trim();
  const tags = [
    locks.gender,
    name,
    locks.hairColor,
    locks.hairLength,
    ...locks.hairstyle ? locks.hairstyle.split(', ') : [],
    ...locks.eyes ? locks.eyes.split(', ') : [],
    'solo',
    'portrait',
    'upper body',
    'looking at viewer',
  ].filter(Boolean);
  return [...new Set(tags)].join(', ');
}

/**
 * Stage 1 — character + artist base PFP (no recipe costume). Composition varies per combo id.
 */
export function buildBasePrompt({ character, artist, variation = 'base', compositionSeed = '' }) {
  const core = sanitizeTags(character.core_tags || '');
  const artistTag = formatArtistTag(artist);
  const seed = compositionSeed || `${character.character}:${artist.artist}:${variation}`;

  const parts = [
    sentence(buildDanbooruTagLead(character)),
    sentence(buildCharacterAnchor(character)),
    sentence(`Art style: ${artistTag}`),
    sentence(BASE_RENDER_SPEC),
    sentence(BASE_LIVING_SPEC),
    sentence(BASE_BACKGROUND_SPEC),
    sentence(BASE_BODY_SPEC),
    sentence(BASE_NECK_SPEC),
    sentence(BASE_HAIR_SPEC),
    sentence(BASE_OUTFIT_SPEC),
    ...buildBaseCompositionBlock({ seed, variation, coreTags: core }),
    sentence(PFP_FACE_SPEC),
    sentence('Square 1:1 solo avatar portrait, masterpiece, best quality, highly detailed'),
    sentence(buildCharacterReinforcement(character)),
    sentence(PFP_COMPOSITION_GUARDS),
  ];

  return parts.filter(Boolean).join(' ');
}

export function buildBaseNegativePrompt() {
  return [
    PFP_NEGATIVE_PROMPT,
    'heavy costume, armor, pauldrons, horns, crown, themed accessories, elaborate VFX, busy themed background',
    'white rectangle, white box, panel behind head, geometric hair, blocky hair, rectangular hair clumps',
    'floating head, disembodied head, severed neck, no shoulders, cropped shoulders',
    'mannequin, statue, doll stand, pedestal, sculpture base, display stand, figurine, collectible figure, action figure, character figure, bronze sculpture, marble sculpture, on a stand',
    'thick black outlines, flat color blocks, chibi, low detail hair',
  ].join(', ');
}

export function baseSeedForCombo(comboId) {
  return stableSeedFromComboId(`${comboId}:${PROMPT_REVISION}`);
}

/**
 * Stage 2 — apply gacha recipe costume, accessories, VFX, and background via image edit.
 */
export function buildRecipeEditPrompt({
  recipe,
  recipeId,
  character,
  variation = 'base',
  seed = '',
  categoryId = '',
  identityLocks = null,
}) {
  const core = sanitizeTags(character.core_tags || '');
  const locks = identityLocks ?? extractIdentityLocks(core);
  const charName = slugToDisplay(character.character);
  const tone = categoryVariationTone(categoryId, variation);

  const parts = [
    `Transform this portrait into ${recipeId} gacha collectible PFP style.`,
    `Preserve ${charName}'s exact face, bone structure, hairstyle (${locks.hairstyle || 'unchanged'}), eye color (${locks.eyes || 'unchanged'}), and pose from the reference image.`,
    sentence(VARIATION_FRAMING[variation] || VARIATION_FRAMING.base),
    tone ? sentence(`${tone} tier treatment`) : null,
    ...recipePromptSections(recipe, {
      variation,
      seed,
      coreTags: core,
      identityLocks: locks,
    }).map((line) => sentence(line)),
    sentence(
      'Edit scope: apply recipe costume, accessories, VFX, and background only — do not replace or genericize the character',
    ),
    sentence(buildCharacterReinforcement(character, recipeId)),
  ];

  return parts.filter(Boolean).join(' ');
}

export function sentence(line) {
  if (!line) return null;
  const trimmed = line.trim();
  if (!trimmed) return null;
  return trimmed.endsWith('.') ? trimmed : `${trimmed}.`;
}

export function resolveVariationRecipe(baseRecipe, variation, categoryLayers = {}) {
  if (variation === 'ascended' && categoryLayers.ascended) {
    return mergeRecipeLayers(baseRecipe, categoryLayers.ascended);
  }
  if (variation === 'mythic' && categoryLayers.mythic) {
    const withAscended = categoryLayers.ascended
      ? mergeRecipeLayers(baseRecipe, categoryLayers.ascended)
      : baseRecipe;
    return mergeRecipeLayers(withAscended, categoryLayers.mythic);
  }
  return baseRecipe;
}

export function parseVariationTiers(raw) {
  const fallback = ['base', 'ascended', 'mythic'];
  if (!raw) return fallback;
  const tiers = String(raw)
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t === 'base' || t === 'ascended' || t === 'mythic');
  return tiers.length ? tiers : fallback;
}

/**
 * Collection PFP recipe + Danbooru character identity + @artist style + composition variant.
 */
export function buildMixedPrompt({
  recipe,
  character,
  artist,
  categoryBasePrompt,
  variation = 'base',
  compositionSeed = '',
  recipeId = '',
  categoryId = '',
}) {
  const core = sanitizeTags(character.core_tags || '');
  const identityLocks = extractIdentityLocks(core);
  const artistTag = formatArtistTag(artist);
  const seed = compositionSeed || `${recipeId}:${character.trigger}:${variation}`;

  const base =
    categoryBasePrompt?.trim() ||
    'A close-up portrait, cinematic lighting, detailed digital art style, sharp focus on face, premium PFP composition';
  const baseSentence = sentence(base);
  const charName = slugToDisplay(character.character);

  const parts = [
    sentence(buildCharacterAnchor(character)),
    sentence(`Art style: ${artistTag}`),
    sentence(PFP_RENDER_SPEC),
    baseSentence,
    ...buildCompositionBlock({ seed, variation, coreTags: core, recipeId, categoryId }),
    sentence(PFP_FACE_SPEC),
    sentence(
      `Apply recipe as costume overlay on ${charName}: keep character face, ${identityLocks.hairstyle || 'hairstyle'}, and ${identityLocks.eyes || 'eye color'} exactly`,
    ),
    ...recipePromptSections(recipe, { variation, seed, coreTags: core, identityLocks }).map((line) =>
      sentence(line),
    ),
    sentence(VARIATION_FRAMING[variation] || VARIATION_FRAMING.base),
    sentence(buildCharacterReinforcement(character, recipeId)),
    sentence(PFP_COMPOSITION_GUARDS),
  ];

  return parts.filter(Boolean).join(' ');
}

export function buildMixedNegativePrompt(variation = 'base') {
  const shared = PFP_NEGATIVE_PROMPT;
  if (variation === 'ascended') {
    return `${shared}, flat lighting, muddy accessories, washed out colors, timid expression`;
  }
  if (variation === 'mythic') {
    return `${shared}, weak aura, dull eyes, flat colors, underwhelming effects, timid expression`;
  }
  return `${shared}, heavy vfx covering face, lens flare over eyes, overpowering background`;
}

export function comboId(recipeId, characterSlug, artistSlug, variation = 'base') {
  if (!variation || variation === 'base') {
    return `${recipeId}__${characterSlug}__${artistSlug}`;
  }
  return `${recipeId}__${variation}__${characterSlug}__${artistSlug}`;
}

export function safeCollectionId(id) {
  return String(id || 'unknown')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'unknown';
}

function makeComboEntry({ category, recipeEdit, character, artist, variation = 'base' }) {
  const mergedRecipe = resolveVariationRecipe(
    recipeEdit.recipe,
    variation,
    category.variationLayers ?? {},
  );
  const id = comboId(recipeEdit.id, character.character, artist.artist, variation);
  const core = sanitizeTags(character.core_tags || '');
  const identityLocks = extractIdentityLocks(core);
  const basePrompt = buildBasePrompt({
    character,
    artist,
    variation,
    compositionSeed: id,
  });
  const editPrompt = buildRecipeEditPrompt({
    recipe: mergedRecipe,
    recipeId: recipeEdit.id,
    character,
    variation,
    seed: id,
    categoryId: category.id,
    identityLocks,
  });
  const baseNegativePrompt = buildBaseNegativePrompt();
  const genParams = variationGenParams(variation);

  return {
    id,
    collectionId: category.id,
    collectionName: category.name,
    recipeId: recipeEdit.id,
    variation,
    character: character.character,
    characterTrigger: character.trigger,
    characterCopyright: character.copyright,
    artist: artist.artist,
    artistTrigger: artist.trigger,
    pipeline: 'base-edit',
    basePrompt,
    baseNegativePrompt,
    baseModel: ANIMADEX_BASE_MODEL,
    baseSeed: baseSeedForCombo(id),
    editPrompt,
    editModel: ANIMADEX_EDIT_MODEL,
    prompt: basePrompt,
    edit: editPrompt,
    negativePrompt: baseNegativePrompt,
    model: ANIMA_MODEL,
    ...genParams,
  };
}

/**
 * Build combinations: gacha collection recipe × character × artist.
 * Batches are grouped by gacha category (mythic_beasts, fae_sylvan, …).
 */
export function buildCombinations(characters, artists, gachaCategories, options = {}) {
  const {
    charactersPerRecipe = Number(process.env.ANIMADEX_CHARACTERS_PER_RECIPE) || 1,
    artistsPerCharacter = Number(process.env.ANIMADEX_ARTISTS_PER_CHARACTER) || 3,
    maxPerBatch = Number(process.env.ANIMADEX_MAX_PER_BATCH) || 100,
    variationTiers = parseVariationTiers(process.env.ANIMADEX_VARIATION_TIERS),
  } = options;

  if (!characters.length || !artists.length || !gachaCategories.length) {
    return {
      collections: [],
      combinations: [],
      stats: { collections: 0, combinations: 0, recipes: 0 },
    };
  }

  let charCursor = 0;
  let artistCursor = 0;
  const combinations = [];
  const collections = [];
  let recipeCount = 0;

  for (const category of gachaCategories) {
    const collectionCombos = [];

    for (const recipeEdit of category.recipes) {
      recipeCount += 1;
      for (const variation of variationTiers) {
        if (variation === 'ascended' && !category.variationLayers?.ascended) continue;
        if (variation === 'mythic' && !category.variationLayers?.mythic) continue;

        for (let c = 0; c < charactersPerRecipe; c += 1) {
          const character = characters[charCursor % characters.length];
          charCursor += 1;

          for (let a = 0; a < artistsPerCharacter; a += 1) {
            const artist = artists[artistCursor % artists.length];
            artistCursor += 1;
            const entry = makeComboEntry({
              category,
              recipeEdit,
              character,
              artist,
              variation,
            });
            collectionCombos.push(entry);
            combinations.push(entry);
          }
        }
      }
    }

    if (!collectionCombos.length) continue;

    const batches = [];
    for (let i = 0; i < collectionCombos.length; i += maxPerBatch) {
      batches.push(collectionCombos.slice(i, i + maxPerBatch));
    }

    collections.push({
      id: category.id,
      name: category.name,
      recipeCount: category.recipes.length,
      variationTiers,
      characterCount: characters.length,
      combinationCount: collectionCombos.length,
      batchCount: batches.length,
      batches,
    });
  }

  return {
    collections,
    combinations,
    stats: {
      collections: collections.length,
      combinations: combinations.length,
      characters: characters.length,
      artists: artists.length,
      recipes: recipeCount,
      charactersPerRecipe,
      artistsPerCharacter,
      variationTiers,
    },
  };
}

export function buildProgramRecipe(combinations, { id = 'animadex_anima_batch', model = ANIMA_MODEL } = {}) {
  return {
    id,
    model,
    promptTemplate: '{{prompt}}',
    variables: {
      prompt: combinations.map((c) => c.prompt),
    },
  };
}

export function ensureAnimadexDirs() {
  for (const dir of [dataDir, recipesDir, mediaDir, basesDir, path.join(rootDir, '.tmp/animadex')]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function seedFromSamples(samplesDir = defaultSamplesDir) {
  ensureAnimadexDirs();
  const charSrc = path.join(samplesDir, 'characters.csv');
  const artistSrc = path.join(samplesDir, 'artists.csv');
  if (fs.existsSync(charSrc)) {
    fs.copyFileSync(charSrc, path.join(dataDir, 'characters.csv'));
  }
  if (fs.existsSync(artistSrc)) {
    fs.copyFileSync(artistSrc, path.join(dataDir, 'artists.csv'));
  }
}

export function resetGenerationProgress() {
  const progressPath = path.join(rootDir, '.tmp/animadex/generation-progress.json');
  fs.mkdirSync(path.dirname(progressPath), { recursive: true });
  fs.writeFileSync(progressPath, JSON.stringify({ completed: [], failed: {} }, null, 2));
}
