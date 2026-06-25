import type { HolderRow } from "@/lib/studio/types";

export function HolderLeaderboard({ holders }: { holders: HolderRow[] }) {
  if (holders.length === 0) {
    return <p className="text-sm text-gray-500">No holders yet.</p>;
  }

  return (
    <ol className="space-y-2">
      {holders.map((h, i) => (
        <li
          key={h.ownerId}
          className="flex items-center justify-between rounded-xl border border-edge bg-panelMuted px-3 py-2 text-sm"
        >
          <div className="flex items-center gap-2">
            <span className="w-5 text-xs text-gray-500">{i + 1}</span>
            {h.isKing && <span title="King of the hill">👑</span>}
            <span className="font-mono text-xs text-gray-300">
              {h.ownerId.slice(0, 8)}…
            </span>
          </div>
          <div className="text-right">
            <span className="font-medium text-neonSoft">{h.shareCount}</span>
            <span className="ml-1 text-xs text-gray-500">({h.percentSupply}%)</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
