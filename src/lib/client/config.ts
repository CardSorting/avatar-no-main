/**
 * Central client-side configuration registry for performance, preloading,
 * and connection orchestration parameters.
 */
export const CLIENT_CONFIG = {
  /** Next.js link prefetching default behavior. */
  defaultPrefetch: false,

  gacha: {
    /** Theatrical pack-opening countdown duration (seconds). */
    revealCountdownSeconds: 5,
  },

  polling: {
    /** REST poll interval when SSE is healthy (backup heartbeat). */
    pollMsConnected: 15000,
    /** REST poll interval when SSE is disconnected (backup transport). */
    pollMsDisconnected: 1200,
    /** Stop polling completed batches with no imageUrl after this many REST attempts. */
    completedNoImageMaxPolls: 45,
  },

  sse: {
    /** SSE reconnect backoff base (ms). */
    reconnectBaseMs: 1000,
    /** SSE reconnect backoff cap (ms). */
    reconnectMaxMs: 30000,
  },

  imagePreload: {
    /** Image preload retries before surfacing CDN failure. */
    maxRetries: 3,
    /** Image preload retry base delay (ms). */
    retryBaseMs: 800,
  },
} as const;
