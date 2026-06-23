"use client";

import { useEffect, useState } from "react";
import {
  IMAGE_PRELOAD_MAX_RETRIES,
  IMAGE_PRELOAD_RETRY_BASE_MS,
} from "@/lib/batches/client/constants";
import {
  isImagePreloadFailed,
  isImagePreloaded,
  markImagePreloadFailed,
  markImagePreloaded,
} from "@/lib/batches/client/image-preload-cache";

/**
 * Preloads a remote image before reveal (standard gacha / loot-box UX).
 * Retries transient CDN failures; shares decode state via module cache.
 */
export function useImagePreload(url: string | null | undefined): {
  ready: boolean;
  failed: boolean;
} {
  const [ready, setReady] = useState(() => !url || isImagePreloaded(url));
  const [failed, setFailed] = useState(() => Boolean(url && isImagePreloadFailed(url)));

  useEffect(() => {
    if (!url) {
      setReady(true);
      setFailed(false);
      return;
    }

    if (isImagePreloaded(url)) {
      setReady(true);
      setFailed(false);
      return;
    }
    if (isImagePreloadFailed(url)) {
      setReady(false);
      setFailed(true);
      return;
    }

    setReady(false);
    setFailed(false);
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;

    const load = () => {
      const img = new window.Image();
      img.decoding = "async";

      img.onload = () => {
        if (cancelled) return;
        markImagePreloaded(url);
        setReady(true);
        setFailed(false);
      };
      img.onerror = () => {
        if (cancelled) return;
        if (attempt < IMAGE_PRELOAD_MAX_RETRIES) {
          attempt += 1;
          retryTimer = setTimeout(load, IMAGE_PRELOAD_RETRY_BASE_MS * 2 ** (attempt - 1));
        } else {
          markImagePreloadFailed(url);
          setReady(false);
          setFailed(true);
        }
      };
      img.src = url;
    };

    load();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [url]);

  return { ready, failed };
}
