"use client";

import type { StreamConnectionStatus } from "@/lib/batches/client/sse-connection";
import { StreamConnectionIndicator } from "./StreamConnectionIndicator";

/** Connection status + optional retry for generation surfaces. */
export function GenerationStatusFooter({
  connectionStatus,
  fetchError,
  isOffline = false,
  onRetry,
}: {
  connectionStatus: StreamConnectionStatus;
  fetchError?: string | null;
  isOffline?: boolean;
  onRetry?: () => void;
}) {
  const showRetry = Boolean(fetchError && onRetry);

  if (!isOffline && connectionStatus === "connected" && !showRetry) return null;
  if (!isOffline && connectionStatus === "idle" && !showRetry) return null;

  return (
    <div className="mt-2 flex flex-col items-center gap-2">
      {isOffline ? (
        <p className="text-xs text-amber-400/90" role="status">
          You&apos;re offline — live updates paused.
        </p>
      ) : (
        <StreamConnectionIndicator status={connectionStatus} />
      )}
      {showRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-edge px-3 py-1.5 text-xs text-gray-300 hover:text-white"
        >
          Retry
        </button>
      )}
    </div>
  );
}
