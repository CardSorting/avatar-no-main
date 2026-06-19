"use client";

import type { StreamConnectionStatus } from "@/lib/batches/client/sse-connection";

/** Subtle degraded-mode indicator when SSE is reconnecting. */
export function StreamConnectionIndicator({ status }: { status: StreamConnectionStatus }) {
  if (status === "connected" || status === "idle") return null;

  return (
    <p className="text-xs text-amber-400/90" role="status">
      {status === "connecting"
        ? "Connecting to live updates…"
        : "Reconnecting… updates may be delayed."}
    </p>
  );
}
