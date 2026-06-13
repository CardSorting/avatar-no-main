import type { RarityTier } from "@/lib/types";

const LABELS: Record<RarityTier, string> = { ur: "UR", ssr: "SSR", sr: "SR", r: "R" };

/** Rarity tier chip used across forge + marketplace. */
export function TierChip({ tier }: { tier: RarityTier }) {
  return (
    <span
      className={`tier-${tier} inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide`}
    >
      {LABELS[tier] ?? tier}
    </span>
  );
}
