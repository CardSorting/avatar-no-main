import { TierChip } from "@/components/TierChip";
import type { RarityTier, RateTable } from "@/lib/types";
import { LandingSectionHeader } from "./LandingSectionHeader";

const TIERS: RarityTier[] = ["ur", "ssr", "sr", "r"];

const TIER_BAR_CLASS: Record<RarityTier, string> = {
  ur: "bg-ur",
  ssr: "bg-ssr",
  sr: "bg-sr",
  r: "bg-r",
};

const WELFARE = [
  {
    title: "Pity",
    highlight: "SSR+ at 90 · UR at 200",
    body: "Soft pity ramps rare weights. Hard pity guarantees SSR+ and UR at configurable pull counts.",
  },
  {
    title: "Spark",
    highlight: "SSR+ every 10 pulls",
    body: "Earn spark on pulls without SSR+. At threshold, your next pull is guaranteed SSR+.",
  },
  {
    title: "SR floor",
    highlight: "SR+ every 10 pulls",
    body: "Industry-standard SR guarantee—every tenth pull without SR+ triggers a guaranteed SR+ floor.",
  },
] as const;

/** Gacha-style rate disclosure with base + banner-effective rates. */
export function LandingRatePanel({
  rates,
  oddsLabel,
  effectiveRates,
}: {
  rates: RateTable;
  oddsLabel: string;
  effectiveRates?: Record<string, number>;
}) {
  const slotCount = effectiveRates?.slotCount ?? 0;
  const hasEffective = slotCount > 0;

  return (
    <section id="rates" className="scroll-mt-28 mt-14">
      <LandingSectionHeader
        eyebrow="Fair play"
        title="Transparent pull rates & welfare"
        description="Base tier odds plus banner-adjusted effective rates on the current featured pool."
      />
      <div className="rounded-2xl border border-edge bg-panel p-6">
        <p className="mb-3 text-xs font-medium text-gray-500">Base disclosed rates</p>
        <div className="flex h-3 overflow-hidden rounded-full">
          {TIERS.map((tier) => (
            <div
              key={tier}
              className={`${TIER_BAR_CLASS[tier]} transition-all`}
              style={{ width: `${rates[tier]}%` }}
              title={`${tier.toUpperCase()} ${rates[tier]}%`}
            />
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {TIERS.map((tier) => (
            <div
              key={tier}
              className="inline-flex items-center gap-2 rounded-lg border border-edge bg-ink/40 px-3 py-2"
            >
              <TierChip tier={tier} />
              <span className="text-sm font-semibold tabular-nums text-white">{rates[tier]}%</span>
            </div>
          ))}
        </div>

        {hasEffective && (
          <div className="mt-6 rounded-xl border border-neon/20 bg-neon/5 p-4">
            <p className="text-xs font-medium text-neonSoft">
              Effective rates on current banner ({slotCount.toLocaleString()} slots)
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              {TIERS.map((tier) => {
                const value = effectiveRates?.[tier];
                if (value == null) return null;
                return (
                  <div
                    key={`eff-${tier}`}
                    className="inline-flex items-center gap-2 rounded-lg border border-neon/20 bg-ink/40 px-3 py-2"
                  >
                    <TierChip tier={tier} />
                    <span className="text-sm font-semibold tabular-nums text-white">{value}%</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <p className="mt-4 text-xs leading-relaxed text-gray-500">{oddsLabel}</p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {WELFARE.map((w) => (
            <div key={w.title} className="rounded-xl border border-edge/80 bg-ink/30 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">{w.title}</h3>
                <span className="rounded-full bg-neon/15 px-2 py-0.5 text-[10px] font-medium text-neonSoft">
                  {w.highlight}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-gray-500">{w.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
