import {
  ART_STYLES,
  COMPOSITIONS,
  BACKGROUNDS,
  EXPRESSIONS,
} from "./presets";
import type { StudioCustomization } from "./types";

const PRESET_IDS = new Set([
  ...ART_STYLES.map((p) => p.id),
  ...COMPOSITIONS.map((p) => p.id),
  ...BACKGROUNDS.map((p) => p.id),
  ...EXPRESSIONS.map((p) => p.id),
]);

const MAX_REFERENCE_BYTES = 8 * 1024 * 1024;
const MAX_TAG_LEN = 40;
const MAX_TAGS = 12;

export function validateReferenceImage(dataUrl: string): string | null {
  if (!dataUrl.startsWith("data:image/")) return "invalid_image_format";
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return "invalid_image_format";
  const payload = dataUrl.slice(comma + 1);
  const approxBytes = Math.ceil((payload.length * 3) / 4);
  if (approxBytes > MAX_REFERENCE_BYTES) return "image_too_large";
  return null;
}

export function validateCustomization(custom: StudioCustomization): string | null {
  if (!PRESET_IDS.has(custom.artStyleId)) return "invalid_art_style";
  if (!PRESET_IDS.has(custom.compositionId)) return "invalid_composition";
  if (!PRESET_IDS.has(custom.backgroundId)) return "invalid_background";
  if (!PRESET_IDS.has(custom.expressionId)) return "invalid_expression";
  if (custom.accentColor != null && custom.accentColor !== "") {
    if (!/^#[0-9a-fA-F]{3,8}$/.test(custom.accentColor)) return "invalid_accent_color";
  }
  return null;
}

export function validateTags(tags: string[]): string | null {
  if (tags.length > MAX_TAGS) return "too_many_tags";
  for (const t of tags) {
    if (typeof t !== "string" || t.trim().length === 0 || t.length > MAX_TAG_LEN) {
      return "invalid_tag";
    }
  }
  return null;
}

export function validateTitle(title: string): string | null {
  const t = title.trim();
  if (t.length === 0) return "title_required";
  if (t.length > 200) return "title_too_long";
  return null;
}

export function sanitizeTags(tags: string[]): string[] {
  return tags
    .map((t) => t.trim().slice(0, MAX_TAG_LEN))
    .filter(Boolean)
    .slice(0, MAX_TAGS);
}
