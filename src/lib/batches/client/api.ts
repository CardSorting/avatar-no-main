import {
  batchDetailToGenerationState,
  type BatchDetailResponse,
  type BatchGenerationState,
} from "./stream-events";

export class BatchFetchError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "BatchFetchError";
  }
}

const FETCH_MAX_RETRIES = 2;
const FETCH_RETRY_BASE_MS = 400;

function isRetryableStatus(status: number): boolean {
  return status >= 500 || status === 408 || status === 429;
}

async function fetchBatchDetail(
  batchId: string,
  signal?: AbortSignal,
): Promise<BatchDetailResponse> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= FETCH_MAX_RETRIES; attempt += 1) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    try {
      const res = await fetch(`/api/batches/${batchId}`, {
        cache: "no-store",
        credentials: "same-origin",
        signal,
      });

      if (res.status === 404) {
        throw new BatchFetchError("Batch not found", 404);
      }
      if (!res.ok) {
        if (isRetryableStatus(res.status) && attempt < FETCH_MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, FETCH_RETRY_BASE_MS * 2 ** attempt));
          continue;
        }
        throw new BatchFetchError(`Batch fetch failed (${res.status})`, res.status);
      }

      return (await res.json()) as BatchDetailResponse;
    } catch (err) {
      if (err instanceof BatchFetchError) throw err;
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      lastError = err;
      if (attempt < FETCH_MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, FETCH_RETRY_BASE_MS * 2 ** attempt));
        continue;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Batch fetch failed");
}

/** Fetches GET /api/batches/:id and maps to generation state. */
export async function fetchBatchGenerationState(
  batchId: string,
  signal?: AbortSignal,
): Promise<BatchGenerationState> {
  const data = await fetchBatchDetail(batchId, signal);
  return batchDetailToGenerationState(data);
}
