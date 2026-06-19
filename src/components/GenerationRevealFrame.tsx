"use client";

import type { ReactNode } from "react";
import { GenerationLiveRegion } from "./GenerationLiveRegion";
import { GenerationProgressBar } from "./GenerationProgressBar";
import { GenerationStatusFooter } from "./GenerationStatusFooter";
import type { StreamConnectionStatus } from "@/lib/batches/client/sse-connection";

/** Shared chrome for batch/pack generation reveal surfaces. */
export function GenerationRevealFrame({
  statusLabel,
  connectionStatus,
  fetchError,
  isOffline,
  onRetry,
  isGenerating,
  progress,
  children,
}: {
  statusLabel: string;
  connectionStatus: StreamConnectionStatus;
  fetchError?: string | null;
  isOffline?: boolean;
  onRetry?: () => void;
  isGenerating?: boolean;
  progress?: number | null;
  children: ReactNode;
}) {
  return (
    <>
      <GenerationLiveRegion message={statusLabel} />
      {children}
      {isGenerating && progress != null && progress > 0 && (
        <div className="mx-auto mt-3 max-w-md">
          <GenerationProgressBar progress={progress} />
        </div>
      )}
      <GenerationStatusFooter
        connectionStatus={connectionStatus}
        fetchError={fetchError}
        isOffline={isOffline}
        onRetry={onRetry}
      />
    </>
  );
}
