import { CLIENT_CONFIG } from "@/lib/client/config";

/**
 * Module-level image preload cache — avoids duplicate decode when useImagePreload
 * hands off to AvatarImage (common gacha reveal pattern).
 */

const loadedUrls = new Set<string>();
const failedUrls = new Set<string>();
const inFlightPreloads = new Map<string, Promise<void>>();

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
    inFlightPreloads.delete(url);
    return;
  }
  loadedUrls.clear();
  failedUrls.clear();
  inFlightPreloads.clear();
}

/**
 * Preloads a remote image with retry logic, deduplicating concurrent loads.
 */
export function preloadImage(url: string): Promise<void> {
  if (loadedUrls.has(url)) return Promise.resolve();
  if (failedUrls.has(url)) return Promise.reject(new Error("Preload failed previously"));

  const existing = inFlightPreloads.get(url);
  if (existing) return existing;

  const promise = new Promise<void>((resolve, reject) => {
    let attempt = 0;

    const load = () => {
      const img = new window.Image();
      img.decoding = "async";

      img.onload = () => {
        resolve();
      };

      img.onerror = () => {
        if (attempt < CLIENT_CONFIG.imagePreload.maxRetries) {
          attempt += 1;
          const delay = CLIENT_CONFIG.imagePreload.retryBaseMs * 2 ** (attempt - 1);
          setTimeout(load, delay);
        } else {
          reject(new Error(`Failed to load image after ${CLIENT_CONFIG.imagePreload.maxRetries} attempts`));
        }
      };

      img.src = url;
    };

    load();
  })
    .then(() => {
      loadedUrls.add(url);
      failedUrls.delete(url);
      inFlightPreloads.delete(url);
    })
    .catch((err) => {
      failedUrls.add(url);
      loadedUrls.delete(url);
      inFlightPreloads.delete(url);
      throw err;
    });

  inFlightPreloads.set(url, promise);
  return promise;
}
