import fs from 'node:fs';
import path from 'node:path';

export const MYSTERY_PLACEHOLDER_COUNT = 10;

export function mysteryPlaceholderDir(mediaDir) {
  return path.join(mediaDir, 'placeholders');
}

export function listMysteryPlaceholders(mediaDir) {
  const dir = mysteryPlaceholderDir(mediaDir);
  const files = Array.from({ length: MYSTERY_PLACEHOLDER_COUNT }, (_, index) => {
    const name = `mystery-${String(index + 1).padStart(2, '0')}.png`;
    return path.join(dir, name);
  });

  for (const file of files) {
    if (!fs.existsSync(file)) {
      throw new Error(
        `Missing mystery placeholder ${file}. Run: python3 scripts/generate-mystery-placeholders.py`,
      );
    }
  }

  return files;
}

export function mysteryPlaceholderIndex(characterId) {
  let hash = 0;
  for (const char of characterId) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  return Math.abs(hash) % MYSTERY_PLACEHOLDER_COUNT;
}

export function mysteryPlaceholderFor(characterId, mediaDir) {
  const placeholders = listMysteryPlaceholders(mediaDir);
  return placeholders[mysteryPlaceholderIndex(characterId)];
}
