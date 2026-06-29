"use client";

import { useEffect } from "react";

interface PreloadRef {
  count: number;
  el: HTMLLinkElement;
}

const linkPreloadRefs = new Map<string, PreloadRef>();

/**
 * Browser `<link rel="preload">` hint for reveal images (LCP optimization).
 * Reference-counted to prevent duplicate head elements and premature removal.
 */
export function useLinkPreload(url: string | null | undefined): void {
  useEffect(() => {
    if (!url) return;

    let ref = linkPreloadRefs.get(url);
    if (!ref) {
      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "image";
      link.href = url;
      document.head.appendChild(link);
      ref = { count: 1, el: link };
      linkPreloadRefs.set(url, ref);
    } else {
      ref.count += 1;
    }

    return () => {
      const currentRef = linkPreloadRefs.get(url);
      if (currentRef) {
        currentRef.count -= 1;
        if (currentRef.count <= 0) {
          currentRef.el.remove();
          linkPreloadRefs.delete(url);
        }
      }
    };
  }, [url]);
}
