/** Theatrical pack-opening countdown (seconds) — not queue ETA. */
export const REVEAL_COUNTDOWN_SECONDS = 5;

/** REST poll interval when SSE is healthy. */
export const BATCH_POLL_MS_CONNECTED = 15000;

/** REST poll interval when SSE is disconnected (backup transport). */
export const BATCH_POLL_MS_DISCONNECTED = 1200;

/** Stop polling completed batches with no imageUrl after this many REST attempts. */
export const BATCH_COMPLETED_NO_IMAGE_MAX_POLLS = 45;

/** SSE reconnect backoff base (ms). */
export const SSE_RECONNECT_BASE_MS = 1000;

/** SSE reconnect backoff cap (ms). */
export const SSE_RECONNECT_MAX_MS = 30_000;

/** Image preload retries before surfacing CDN failure. */
export const IMAGE_PRELOAD_MAX_RETRIES = 3;

/** Image preload retry base delay (ms). */
export const IMAGE_PRELOAD_RETRY_BASE_MS = 800;
