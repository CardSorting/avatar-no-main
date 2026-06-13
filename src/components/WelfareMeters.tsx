import type { welfareSummary } from "@/lib/gacha/welfare";

type Welfare = ReturnType<typeof welfareSummary>;

function Bar({ percent, className }: { percent: number; className: string }) {
  return (
    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-panelMuted">
      <div className={`h-full rounded-full ${className}`} style={{ width: `${Math.min(percent, 100)}%` }} />
    </div>
  );
}

/**
 * Pity / spark / SR-floor meters for the forge.
 * Renders the welfareSummary (Pity/Spark/SrFloor.summary ports) so players can
 * see soft-pity progress, the next guaranteed pull, drought relief, and the
 * spark / SR-floor counters — mirroring the LiveView welfare panel.
 */
export function WelfareMeters({ welfare }: { welfare: Welfare }) {
  const { pity, spark, srFloor } = welfare;

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <div className="rounded-xl border border-edge bg-panel p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Pity</h3>
          {pity.forcedTier && (
            <span className="rounded-full bg-neon/20 px-2 py-0.5 text-[11px] text-neonSoft">
              {pity.forcedTier.toUpperCase()} guaranteed
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-gray-400">{pity.nextHardPity}</p>
        <div className="mt-3 space-y-2">
          <div>
            <div className="flex justify-between text-[11px] text-gray-500">
              <span>SSR+ {pity.pullsSinceSsr}/{pity.hardSsrAt}</span>
              <span>{pity.ssrProgressPercent}%</span>
            </div>
            <Bar percent={pity.ssrProgressPercent} className="bg-gold" />
          </div>
          <div>
            <div className="flex justify-between text-[11px] text-gray-500">
              <span>UR {pity.pullsSinceUr}/{pity.hardUrAt}</span>
              <span>{pity.urProgressPercent}%</span>
            </div>
            <Bar percent={pity.urProgressPercent} className="bg-ur" />
          </div>
        </div>
        {pity.droughtActive && (
          <p className="mt-2 text-[11px] text-neonSoft">SR drought relief active</p>
        )}
      </div>

      <div className="rounded-xl border border-edge bg-panel p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Spark</h3>
          {spark.guaranteeReady && (
            <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[11px] text-gold">SSR+ next</span>
          )}
        </div>
        <p className="mt-1 text-xs text-gray-400">
          {spark.guaranteeReady ? "Guaranteed SSR+ on your next pull" : `${spark.pullsToSpark} pulls to spark`}
        </p>
        <Bar percent={(spark.points / spark.threshold) * 100} className="bg-gold" />
        <p className="mt-2 text-[11px] text-gray-500">
          {spark.points}/{spark.threshold} · {spark.totalSparkTriggers} triggered
        </p>
      </div>

      <div className="rounded-xl border border-edge bg-panel p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">SR floor</h3>
          {srFloor.guaranteeReady && (
            <span className="rounded-full bg-neon/20 px-2 py-0.5 text-[11px] text-neonSoft">SR+ next</span>
          )}
        </div>
        <p className="mt-1 text-xs text-gray-400">
          {srFloor.guaranteeReady ? "Guaranteed SR+ on your next pull" : `${srFloor.pullsToFloor} pulls to floor`}
        </p>
        <Bar percent={(srFloor.points / srFloor.threshold) * 100} className="bg-neon" />
        <p className="mt-2 text-[11px] text-gray-500">
          {srFloor.points}/{srFloor.threshold} · {srFloor.totalFloorTriggers} triggered
        </p>
      </div>
    </div>
  );
}
