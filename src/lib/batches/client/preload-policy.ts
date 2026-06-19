/**
 * Returns true when a URL is worth preloading for reveal (generated asset, not catalog portrait).
 */
export function shouldPreloadRevealImage(
  url: string | null | undefined,
  status: string,
): boolean {
  if (!url) return false;
  if (status === "completed") return true;
  return url.includes("/avatars/") || url.includes("/generated/");
}
