"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { isImagePreloaded, markImagePreloaded, markImagePreloadFailed } from "@/lib/batches/client/image-preload-cache";

export function AvatarImage({
  src,
  fallbackSrc,
  alt,
  className = "object-cover",
  sizes,
  emptyLabel = "Image unavailable",
  allowFallback = true,
  preloaded = false,
  onLoadError,
}: {
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
  className?: string;
  sizes?: string;
  emptyLabel?: string;
  /** When false, failed loads surface empty state instead of swapping to fallbackSrc. */
  allowFallback?: boolean;
  /** Skip skeleton when useImagePreload already decoded this URL. */
  preloaded?: boolean;
  onLoadError?: (failedUrl: string) => void;
}) {
  const resolvedSrc = src ?? fallbackSrc ?? null;
  const [currentSrc, setCurrentSrc] = useState(resolvedSrc);
  const [loaded, setLoaded] = useState(
    () => preloaded || Boolean(resolvedSrc && isImagePreloaded(resolvedSrc)),
  );

  useEffect(() => {
    const next = src ?? fallbackSrc ?? null;
    if (!next) {
      setCurrentSrc(null);
      setLoaded(false);
      return;
    }
    setCurrentSrc(next);
    setLoaded(preloaded || isImagePreloaded(next));
  }, [src, fallbackSrc]);

  useEffect(() => {
    if (preloaded && currentSrc) setLoaded(true);
  }, [preloaded, currentSrc]);

  if (!currentSrc) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-panelMuted px-3 text-center text-xs text-gray-500">
        {emptyLabel}
      </div>
    );
  }

  return (
    <>
      {!loaded && (
        <div className="absolute inset-0 animate-pulse bg-panelMuted" aria-hidden />
      )}
      <Image
        key={currentSrc}
        src={currentSrc}
        alt={alt}
        fill
        unoptimized
        sizes={sizes}
        className={`${className} transition-opacity duration-200 ease-out motion-reduce:transition-none ${loaded ? "opacity-100" : "opacity-0"}`}
        onLoad={() => {
          markImagePreloaded(currentSrc);
          setLoaded(true);
        }}
        onError={() => {
          onLoadError?.(currentSrc);
          if (allowFallback && fallbackSrc && currentSrc !== fallbackSrc) {
            setCurrentSrc(fallbackSrc);
            setLoaded(Boolean(isImagePreloaded(fallbackSrc)));
          } else {
            markImagePreloadFailed(currentSrc);
            setCurrentSrc(null);
          }
        }}
      />
    </>
  );
}
