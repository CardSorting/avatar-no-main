/**
 * Module-level image preload cache — avoids duplicate decode when useImagePreload
 * hands off to AvatarImage (common gacha reveal pattern).
 */

const loadedUrls = new Set<string>();
const failedUrls = new Set<string>();

export function isImagePreloaded(url: string): boolean {
  return loadedUrls.has(url);
}

export function isImagePreloadFailed(url: string): boolean {
  return failedUrls.has(url);
}

export function markImagePreloaded(url: string): void {
  loadedUrls.add(url);
  failedUrls.delete(url);
}

export function markImagePreloadFailed(url: string): void {
  failedUrls.add(url);
  loadedUrls.delete(url);
}

export function clearImagePreloadCache(url?: string): void {
  if (url) {
    loadedUrls.delete(url);
    failedUrls.delete(url);
    return;
  }
  loadedUrls.clear();
  failedUrls.clear();
}
