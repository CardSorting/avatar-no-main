/** CDN or local path for a user-generated avatar (not a catalog reference portrait). */
export function isGeneratedAvatarUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return url.includes("/avatars/") || url.includes("/generated/");
}

/**
 * Returns true when a URL is worth preloading for reveal (generated asset, not catalog portrait).
 */
export function shouldPreloadRevealImage(
  url: string | null | undefined,
  status: string,
): boolean {
  if (!url) return false;
  if (status === "completed") return true;
  return isGeneratedAvatarUrl(url);
}
