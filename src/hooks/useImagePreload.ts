"use client";

import { useEffect, useState } from "react";
import {
  isImagePreloadFailed,
  isImagePreloaded,
  preloadImage,
} from "@/lib/batches/client/image-preload-cache";

/**
 * Preloads a remote image before reveal (standard gacha / loot-box UX).
 * Deduplicates concurrent loads using a module-level promise registry.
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

    preloadImage(url)
      .then(() => {
        if (cancelled) return;
        setReady(true);
        setFailed(false);
      })
      .catch(() => {
        if (cancelled) return;
        setReady(false);
        setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [url]);

  return { ready, failed };
}
