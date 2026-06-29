"use client";

import { PortraitImage } from "@/components/PortraitImage";
import Link from "@/components/Link";
import { useState } from "react";
import { useEventStream, type StreamEvent } from "@/hooks/useEventStream";
import { useBannerCountdown } from "@/hooks/useBannerCountdown";
import { StreamConnectionIndicator } from "@/components/StreamConnectionIndicator";
import type { BannerCharacter, RotationBanner, RotationScheduleEntry } from "@/lib/types";

type BannerPayload = Pick<
  RotationBanner,
  | "featured"
  | "upcoming"
  | "featuredCategoryLabel"
  | "cycleLabel"
  | "cycleIndex"
  | "cycleTotal"
  | "secondsRemaining"
  | "cycleEndsAt"
  | "cycleDurationSeconds"
  | "timeRemaining"
  | "spotlightCharacterId"
  | "pullSummary"
  | "poolSummary"
  | "schedulePreview"
>;

/**
 * Featured gacha banner — 3 character cards, live countdown, rotation schedule.
 * HoYoverse / gacha industry pattern; syncs over gacha:rotation SSE.
 */
export function FeaturedBanner({
  initial,
  showPullHint = false,
  forgeHref = "/forge",
}: {
  initial: BannerPayload;
  showPullHint?: boolean;
  forgeHref?: string;
}) {
  const [banner, setBanner] = useState(initial);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const { remaining, timeRemaining } = useBannerCountdown(banner.cycleEndsAt, banner.secondsRemaining);

  const connectionStatus = useEventStream(["gacha:rotation"], (e: StreamEvent) => {
    if (e.event === "rotation_changed") {
      const next = (e.payload as { banner?: BannerPayload })?.banner;
      if (next) setBanner((prev) => ({ ...prev, ...next }));
    }
  });

  const featured = banner.featured.length > 0 ? banner.featured : banner.upcoming.slice(0, 3);
  const rotationExhausted = banner.pullSummary.rotationExhausted;
  const cycleProgress =
    banner.cycleDurationSeconds > 0
      ? Math.round(((banner.cycleDurationSeconds - remaining) / banner.cycleDurationSeconds) * 1000) / 10
      : 0;

  return (
    <section className="overflow-hidden rounded-2xl border border-neon/25 bg-gradient-to-br from-neon/10 via-panel to-ink shadow-glow">
      <div className="border-b border-edge/80 px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-neonSoft">Featured banner</p>
            <h2 className="mt-1 text-lg font-semibold text-white sm:text-xl">
              {banner.featuredCategoryLabel ?? "Featured collections"}
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              {banner.cycleLabel} · {banner.poolSummary.featuredSlotsLabel}
            </p>
          </div>

          <div className="min-w-[140px] text-right">
            <p className="text-[10px] uppercase tracking-wider text-gray-600">Banner resets in</p>
            <p
              className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white sm:text-3xl"
              aria-live="polite"
            >
              {timeRemaining.compactLabel}
            </p>
            <p className="mt-0.5 text-[11px] text-gray-500">{timeRemaining.label}</p>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex justify-between text-[10px] text-gray-600">
            <span>Cycle progress</span>
            <span>{cycleProgress}% elapsed</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-edge">
            <div
              className="h-full rounded-full bg-gradient-to-r from-neon to-neonSoft transition-all duration-1000"
              style={{ width: `${Math.min(100, cycleProgress)}%` }}
            />
          </div>
        </div>

        {rotationExhausted && (
          <div className="mt-3 rounded-lg border border-gold/30 bg-gold/5 px-3 py-2 text-xs text-gold">
            Featured cases are empty — {banner.poolSummary.offRotationSlots.toLocaleString()} cards remain off-banner.
            Wait for the next rotation or browse all collections.
          </div>
        )}

        {showPullHint && <p className="mt-3 text-xs text-gray-500">{banner.pullSummary.oddsLabel}</p>}
      </div>

      <div className="landing-carousel flex snap-x snap-mandatory gap-4 overflow-x-auto p-5 scrollbar-none sm:grid sm:snap-none sm:grid-cols-3 sm:overflow-visible sm:p-6">
        {featured.map((c, index) => (
          <div key={c.id} className="w-[min(85vw,280px)] shrink-0 snap-center sm:w-auto">
            <FeaturedCard
              character={c}
              spotlight={c.id === banner.spotlightCharacterId}
              priority={index === 0}
            />
          </div>
        ))}
      </div>

      {banner.schedulePreview.length > 0 && (
        <div className="border-t border-edge/80 px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => setScheduleOpen((v) => !v)}
            className="flex w-full items-center justify-between text-left"
            aria-expanded={scheduleOpen}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-600">
              Rotation schedule
            </span>
            <span className="text-xs text-neonSoft">{scheduleOpen ? "Hide" : "Show"}</span>
          </button>
          {(scheduleOpen || banner.schedulePreview.length <= 3) && (
            <RotationScheduleList entries={banner.schedulePreview} />
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-edge/80 px-5 py-3 sm:px-6">
        <div className="text-[11px] text-gray-500">
          {banner.pullSummary.statusLabel}
          {remaining <= 0 && <span className="ml-2 text-neonSoft">Rotating…</span>}
        </div>
        <div className="flex items-center gap-3">
          <StreamConnectionIndicator status={connectionStatus} />
          <Link
            href={forgeHref}
            className="rounded-lg bg-neon px-4 py-2 text-xs font-semibold text-white transition hover:bg-neonSoft"
          >
            Open featured pack
          </Link>
        </div>
      </div>
    </section>
  );
}

function RotationScheduleList({ entries }: { entries: RotationScheduleEntry[] }) {
  return (
    <ol className="mt-3 space-y-2">
      {entries.map((entry) => (
        <li
          key={`${entry.cycleNumber}-${entry.categoryLabel}`}
          className={`rounded-lg border px-3 py-2 text-xs ${
            entry.status === "live"
              ? "border-neon/40 bg-neon/10 text-white"
              : entry.status === "up_next"
                ? "border-gold/30 bg-gold/5 text-gray-200"
                : "border-edge bg-ink/30 text-gray-500"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">
              Cycle {entry.cycleNumber} · {entry.categoryLabel}
            </span>
            <ScheduleStatusPill status={entry.status} />
          </div>
          <p className="mt-1 text-[11px] opacity-80">{entry.characterNames.join(" · ")}</p>
        </li>
      ))}
    </ol>
  );
}

function ScheduleStatusPill({ status }: { status: RotationScheduleEntry["status"] }) {
  const label = status === "live" ? "Live" : status === "up_next" ? "Up next" : "Later";
  return (
    <span className="rounded-full border border-edge/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
      {label}
    </span>
  );
}

function FeaturedCard({
  character,
  spotlight,
  priority = false,
}: {
  character: BannerCharacter;
  spotlight: boolean;
  priority?: boolean;
}) {
  const badge = character.bannerStatusLabel ?? character.statusLabel;

  return (
    <Link
      href={`/marketplace/characters/${character.id}`}
      className={`group block overflow-hidden rounded-xl border bg-panel/80 transition hover:border-neon ${
        spotlight ? "border-neon/50 ring-1 ring-neon/30" : "border-edge"
      } ${character.exhausted ? "opacity-60" : ""}`}
    >
      <div className="relative aspect-[4/5] bg-panelMuted">
        {character.imageUrl && (
          <PortraitImage
            src={character.imageUrl}
            alt={character.name}
            sizes="(max-width: 640px) 85vw, 33vw"
            priority={priority}
            className={`object-cover transition duration-500 group-hover:scale-105 ${
              character.exhausted ? "grayscale" : ""
            }`}
          />
        )}
        <div className="absolute inset-x-0 top-0 flex flex-wrap gap-1 bg-gradient-to-b from-ink/90 to-transparent p-2">
          {spotlight && (
            <span className="rounded-full bg-neon px-2 py-0.5 text-[10px] font-semibold text-white">Spotlight</span>
          )}
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              character.exhausted ? "bg-edge text-gray-500" : "bg-black/60 text-neonSoft"
            }`}
          >
            {badge}
          </span>
        </div>
      </div>
      <div className="p-3">
        <p className="truncate font-medium text-white">{character.name}</p>
        <p className="truncate text-[11px] text-gray-500">{character.categoryLabel ?? character.category}</p>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-edge">
          <div className="h-full bg-neon" style={{ width: `${character.stockPercent}%` }} />
        </div>
        <p className="mt-1 text-[10px] text-gray-600">{character.stockLabel}</p>
      </div>
    </Link>
  );
}
