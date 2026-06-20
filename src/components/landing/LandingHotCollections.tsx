"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import type { BannerCharacter } from "@/lib/types";

/** Horizontal snap carousel of in-stock collections — gacha banner / App Store feature pattern. */
export function LandingHotCollections({
  characters,
  spotlightId,
  excludeIds = [],
}: {
  characters: BannerCharacter[];
  spotlightId: string | null;
  excludeIds?: string[];
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const excluded = new Set(excludeIds);
  const live = characters.filter((c) => !c.exhausted && !excluded.has(c.id)).slice(0, 12);

  if (live.length === 0) return null;

  function scrollBy(direction: -1 | 1) {
    scrollerRef.current?.scrollBy({ left: direction * 280, behavior: "smooth" });
  }

  return (
    <div className="mt-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-neonSoft">Off-banner stock</p>
          <h2 className="mt-2 text-xl font-semibold text-white">More collections with stock</h2>
          <p className="mt-1 text-sm text-gray-500">
            Additional sealed cases outside the current featured rotation—browse hubs or wait for the next banner.
          </p>
        </div>
        <div className="hidden gap-2 sm:flex">
          <CarouselButton label="Previous" onClick={() => scrollBy(-1)}>
            ←
          </CarouselButton>
          <CarouselButton label="Next" onClick={() => scrollBy(1)}>
            →
          </CarouselButton>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="landing-carousel -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 pt-1 scrollbar-none sm:mx-0 sm:px-0"
      >
        {live.map((c) => {
          const spotlight = c.id === spotlightId;
          return (
            <Link
              key={c.id}
              href={`/marketplace/characters/${c.id}`}
              className={`group w-[220px] shrink-0 snap-start overflow-hidden rounded-2xl border bg-panel transition hover:border-neon sm:w-[240px] ${
                spotlight ? "border-neon/50 shadow-glow ring-1 ring-neon/30" : "border-edge"
              }`}
            >
              <div className="relative aspect-[4/5] bg-panelMuted">
                {c.imageUrl && (
                  <Image
                    src={c.imageUrl}
                    alt={c.name}
                    fill
                    sizes="240px"
                    unoptimized
                    className="object-cover transition duration-500 group-hover:scale-105"
                  />
                )}
                <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-ink/90 via-ink/40 to-transparent p-3">
                  {spotlight && (
                    <span className="rounded-full bg-neon/90 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                      Spotlight
                    </span>
                  )}
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink via-ink/80 to-transparent p-3 pt-10">
                  <p className="truncate font-semibold text-white">{c.name}</p>
                  <p className="truncate text-[11px] text-gray-400">{c.categoryLabel ?? c.category}</p>
                </div>
              </div>
              <div className="border-t border-edge px-3 py-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-neonSoft">{c.stockPercent}% left</span>
                  <span className="text-gray-500">{c.stockLabel}</span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-edge">
                  <div className="h-full bg-neon" style={{ width: `${c.stockPercent}%` }} />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function CarouselButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-edge text-gray-400 transition hover:border-neon hover:text-white"
    >
      {children}
    </button>
  );
}
