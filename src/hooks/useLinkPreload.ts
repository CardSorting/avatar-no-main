"use client";

import { useEffect } from "react";

/** Browser `<link rel="preload">` hint for reveal images (LCP optimization). */
export function useLinkPreload(url: string | null | undefined): void {
  useEffect(() => {
    if (!url) return;

    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = url;
    document.head.appendChild(link);

    return () => {
      link.remove();
    };
  }, [url]);
}
