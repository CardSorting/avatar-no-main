import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeRecipeLayers, recipePromptSections } from './collection-recipes-lib.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const animadexRoot = path.join(rootDir, 'collection/animadex');
export const dataDir = path.join(animadexRoot, 'data');
export const recipesDir = path.join(animadexRoot, 'recipes');
export const mediaDir = path.join(animadexRoot, 'media');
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

export const VARIATION_LABELS = {
  base: 'Standard',
  ascended: 'Ascended',
  mythic: 'Mythic',
};

/** Per-tier framing and prestige language layered on top of base composition. */
export const VARIATION_FRAMING = {
  base: 'Standard collectible PFP tier, clean face-forward presentation, restrained VFX, accessories clearly readable.',
  ascended:
    'Ascended prestige PFP tier, elevated rim lighting on hair and shoulders, subtle orbital particle accents, richer accessory gleam and costume embroidery, still unobstructed face.',
  mythic:
    'Mythic masterwork PFP tier, transcendent aura halo, signature spirit motifs orbiting the temples, intensified eyes and prismatic highlights, maximum prestige — face remains centered and fully visible.',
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

export const PFP_COMPOSITION_CORE =
  'Square 1:1 premium avatar PFP, profile picture, solo, head and shoulders only, neckline-up costume, sharp focus on eyes and face, soft depth-of-field background, masterpiece, best quality, highly detailed';

export const PFP_COMPOSITION_GUARDS =
  'No full body, no legs, no feet, no hands covering face, no busy background clutter, no cropped forehead, no cut-off chin, no extra faces, no watermark, no text, no oversized accessories over eyes, no mask or visor over face';

export const PFP_NEGATIVE_PROMPT =
  'full body, wide shot, cowboy shot, legs, feet, knees, hips, hands over face, busy background, cluttered composition, dutch angle, cropped forehead, cut off chin, out of frame face, multiple people, duplicate, extra heads, low quality, blurry face, bad anatomy, bad hands, watermark, text, logo, oversized hat covering eyes, mask covering face, sunglasses covering eyes, scene illustration, action pose, environment storytelling';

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

function buildCompositionBlock({ seed, variation, coreTags, recipeId }) {
  return [
    sentence(`Avatar pose: ${pickCompositionVariant(seed, variation)}`),
    sentence(VARIATION_POSE_HINT[variation] || VARIATION_POSE_HINT.base),
    sentence(`Camera: ${VARIATION_CAMERA[variation] || VARIATION_CAMERA.base}`),
    sentence(PFP_FRAMING_SPEC.join(' ')),
    sentence(inferSubjectFraming(coreTags)),
    sentence(recipeThemeMood(recipeId)),
    sentence(PFP_COMPOSITION_CORE),
    sentence(`Lighting: ${pickLightingAccent(seed, variation)}`),
  ].filter(Boolean);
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
}) {
  const core = sanitizeTags(character.core_tags || '');
  const identity = core ? `${character.trigger}, ${core}` : character.trigger;
  const artistTag = `@${artist.trigger}`;
  const seed = compositionSeed || `${recipeId}:${identity}:${variation}`;

  const base =
    categoryBasePrompt?.trim() ||
    'A close-up portrait, cinematic lighting, detailed digital art style, sharp focus on face, premium PFP composition';
  const baseSentence = sentence(base);

  const parts = [
    baseSentence,
    ...buildCompositionBlock({ seed, variation, coreTags: core, recipeId }),
    sentence(
      `Portrait subject: ${identity}. Preserve recognizable character likeness, hairstyle, eye color, and gender presentation.`,
    ),
    ...recipePromptSections(recipe, { variation }).map((line) => sentence(line)),
    sentence(VARIATION_FRAMING[variation] || VARIATION_FRAMING.base),
    sentence(`Art style: ${artistTag}`),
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
  const prompt = buildMixedPrompt({
    recipe: mergedRecipe,
    character,
    artist,
    categoryBasePrompt: category.basePrompt,
    variation,
    compositionSeed: id,
    recipeId: recipeEdit.id,
  });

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
    prompt,
    negativePrompt: buildMixedNegativePrompt(variation),
    model: ANIMA_MODEL,
    ...variationGenParams(variation),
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
  for (const dir of [dataDir, recipesDir, mediaDir, path.join(rootDir, '.tmp/animadex')]) {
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
