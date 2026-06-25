/** Art style, composition, and recipe-building presets for Studio. */

export interface StylePreset {
  id: string;
  label: string;
  description: string;
  recipeHint: string;
}

export const ART_STYLES: StylePreset[] = [
  {
    id: "anime_clean",
    label: "Clean Anime",
    description: "Polished cel-shaded anime portrait",
    recipeHint: "clean anime cel-shading, soft highlights, crisp linework",
  },
  {
    id: "cyberpunk",
    label: "Cyberpunk",
    description: "Neon-lit futuristic edge",
    recipeHint: "cyberpunk neon accents, holographic UI glow, techwear details",
  },
  {
    id: "fantasy_epic",
    label: "Fantasy Epic",
    description: "High-fantasy heroic portrait",
    recipeHint: "epic fantasy lighting, ornate magical accents, painterly depth",
  },
  {
    id: "retro_pixel",
    label: "Retro Pixel",
    description: "16-bit inspired pixel art PFP",
    recipeHint: "retro pixel art style, limited palette, chunky pixels on portrait",
  },
  {
    id: "watercolor",
    label: "Watercolor",
    description: "Soft hand-painted wash",
    recipeHint: "delicate watercolor washes, paper texture, soft edges",
  },
  {
    id: "comic_ink",
    label: "Comic Ink",
    description: "Bold inked comic book style",
    recipeHint: "bold comic ink outlines, halftone shading, dynamic contrast",
  },
];

export const COMPOSITIONS: StylePreset[] = [
  {
    id: "headshot",
    label: "Headshot",
    description: "Tight face crop, classic PFP",
    recipeHint: "tight headshot crop, face centered, minimal shoulders",
  },
  {
    id: "bust",
    label: "Bust",
    description: "Head and shoulders, both visible",
    recipeHint: "head-and-shoulders bust portrait, both shoulders visible",
  },
  {
    id: "three_quarter",
    label: "3/4 Angle",
    description: "Slight turn, more depth",
    recipeHint: "three-quarter angle portrait, subtle depth, looking at viewer",
  },
  {
    id: "profile",
    label: "Profile",
    description: "Side profile silhouette",
    recipeHint: "clean side profile portrait, strong silhouette",
  },
];

export const BACKGROUNDS: StylePreset[] = [
  {
    id: "gradient_soft",
    label: "Soft Gradient",
    description: "Smooth neutral backdrop",
    recipeHint: "smooth soft gradient background, studio portrait feel",
  },
  {
    id: "neon_void",
    label: "Neon Void",
    description: "Dark with neon rim light",
    recipeHint: "dark void background with neon rim lighting",
  },
  {
    id: "nature_bokeh",
    label: "Nature Bokeh",
    description: "Blurred natural scenery",
    recipeHint: "soft nature bokeh background, dreamy depth of field",
  },
  {
    id: "city_night",
    label: "City Night",
    description: "Urban night skyline blur",
    recipeHint: "blurred city night skyline background",
  },
];

export const EXPRESSIONS: StylePreset[] = [
  {
    id: "confident",
    label: "Confident",
    description: "Assured, slight smile",
    recipeHint: "confident expression, subtle knowing smile",
  },
  {
    id: "mysterious",
    label: "Mysterious",
    description: "Enigmatic, half-lidded gaze",
    recipeHint: "mysterious half-lidded gaze, enigmatic calm",
  },
  {
    id: "fierce",
    label: "Fierce",
    description: "Determined, intense eyes",
    recipeHint: "fierce determined expression, intense focused eyes",
  },
  {
    id: "playful",
    label: "Playful",
    description: "Bright, energetic grin",
    recipeHint: "playful bright grin, energetic warmth",
  },
];

export function findPreset<T extends StylePreset>(list: T[], id: string): T | undefined {
  return list.find((p) => p.id === id);
}
