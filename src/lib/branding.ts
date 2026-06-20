/** Shared GALX product branding for UI, metadata, and integrations. */
export const BRAND = {
  name: "GALX",
  tagline: "Sealed gacha · AI avatars · Trade",
  description:
    "Pull AI-forged avatars from sealed gacha cases and trade on character-centric marketplace auctions.",
  shortDescription: "Sealed-case gacha, AI avatar generation, character-first marketplace.",
} as const;

/** Page title: `Forge · GALX` or `GALX` when no segment is passed. */
export function brandTitle(page?: string): string {
  return page ? `${page} · ${BRAND.name}` : BRAND.name;
}

/** Copyright line for footer. */
export function brandCopyright(year = new Date().getFullYear()): string {
  return `© ${year} ${BRAND.name}`;
}
