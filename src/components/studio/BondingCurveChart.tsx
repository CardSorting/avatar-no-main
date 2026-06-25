"use client";

/** SVG bonding curve chart — mint price per share (PUMP.fun-style preview). */
export function BondingCurveChart({
  points,
  currentShare,
  className = "",
}: {
  points: Array<{ share: number; mintPrice: number }>;
  currentShare?: number;
  className?: string;
}) {
  if (points.length === 0) return null;

  const width = 320;
  const height = 120;
  const pad = { t: 8, r: 8, b: 24, l: 36 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;

  const maxPrice = Math.max(...points.map((p) => p.mintPrice), 1);
  const maxShare = points[points.length - 1]?.share ?? 1;

  const coords = points.map((p) => ({
    x: pad.l + ((p.share - 1) / Math.max(maxShare - 1, 1)) * innerW,
    y: pad.t + innerH - (p.mintPrice / maxPrice) * innerH,
    ...p,
  }));

  const pathD = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const current = currentShare
    ? coords.find((c) => c.share === currentShare) ?? coords[Math.min(currentShare - 1, coords.length - 1)]
    : null;

  return (
    <div className={className}>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" aria-label="Bonding curve chart">
        <defs>
          <linearGradient id="curveFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7c5cff" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#7c5cff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d={`${pathD} L${coords[coords.length - 1].x},${pad.t + innerH} L${coords[0].x},${pad.t + innerH} Z`}
          fill="url(#curveFill)"
        />
        <path d={pathD} fill="none" stroke="#a78bff" strokeWidth="2" />
        {current && (
          <circle cx={current.x} cy={current.y} r="4" fill="#7c5cff" stroke="#fff" strokeWidth="1.5" />
        )}
        <text x={pad.l} y={height - 4} className="fill-gray-500 text-[9px]">
          Share #1
        </text>
        <text x={width - pad.r - 24} y={height - 4} className="fill-gray-500 text-[9px]">
          #{maxShare}
        </text>
        <text x={4} y={pad.t + 8} className="fill-gray-500 text-[9px]">
          {maxPrice} cr
        </text>
      </svg>
    </div>
  );
}
