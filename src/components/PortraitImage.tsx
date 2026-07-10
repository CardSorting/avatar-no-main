"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  acquirePortraitLoadSlot,
  releasePortraitLoadSlot,
} from "@/lib/client/portrait-load-queue";

type PortraitImageProps = {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
};

/**
 * Collection portrait with viewport lazy-load + single-flight decode queue.
 * Prevents hundreds of simultaneous portrait requests on catalog pages.
 */
export function PortraitImage({ src, alt, className, sizes, priority = false }: PortraitImageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const slotHeldRef = useRef(false);
  const [inView, setInView] = useState(priority);
  const [mayLoad, setMayLoad] = useState(priority);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  useEffect(() => {
    if (priority) return;
    const el = rootRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setInView(true);
      },
      { rootMargin: "240px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [priority]);

  useEffect(() => {
    if (priority || !inView) return;

    let cancelled = false;
    void acquirePortraitLoadSlot().then(() => {
      if (cancelled) {
        releasePortraitLoadSlot();
        return;
      }
      slotHeldRef.current = true;
      setMayLoad(true);
    });

    return () => {
      cancelled = true;
      if (slotHeldRef.current) {
        slotHeldRef.current = false;
        releasePortraitLoadSlot();
      }
    };
  }, [inView, priority]);

  const handleDone = () => {
    if (priority) return;
    if (slotHeldRef.current) {
      slotHeldRef.current = false;
      releasePortraitLoadSlot();
    }
  };

  const handleLoad = () => {
    setLoaded(true);
    setFailed(false);
    handleDone();
  };

  const handleError = () => {
    setFailed(true);
    handleDone();
  };

  return (
    <div ref={rootRef} className="absolute inset-0">
      {mayLoad && (
        <Image
          src={src}
          alt={alt}
          fill
          unoptimized
          sizes={sizes}
          priority={priority}
          className={`${className ?? "object-cover"} transition-opacity duration-200 ease-out motion-reduce:transition-none ${loaded ? "opacity-100" : "opacity-0"}`}
          onLoad={handleLoad}
          onError={handleError}
        />
      )}
      {!loaded && (
        <div className={`absolute inset-0 bg-panelMuted ${failed ? "" : "animate-pulse motion-reduce:animate-none"}`} aria-hidden />
      )}
    </div>
  );
}
