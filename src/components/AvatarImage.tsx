"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

export function AvatarImage({
  src,
  fallbackSrc,
  alt,
  className = "object-cover",
  sizes,
  emptyLabel = "Image unavailable",
}: {
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
  className?: string;
  sizes?: string;
  emptyLabel?: string;
}) {
  const [currentSrc, setCurrentSrc] = useState(src || fallbackSrc || null);

  useEffect(() => {
    setCurrentSrc(src || fallbackSrc || null);
  }, [fallbackSrc, src]);

  if (!currentSrc) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-panelMuted px-3 text-center text-xs text-gray-500">
        {emptyLabel}
      </div>
    );
  }

  return (
    <Image
      src={currentSrc}
      alt={alt}
      fill
      unoptimized
      sizes={sizes}
      className={className}
      onError={() => {
        if (fallbackSrc && currentSrc !== fallbackSrc) {
          setCurrentSrc(fallbackSrc);
        } else {
          setCurrentSrc(null);
        }
      }}
    />
  );
}
