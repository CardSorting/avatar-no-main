/**
 * Client for the Phoenix batch-orchestration endpoints.
 *
 * Phoenix owns batch state; this client just creates/reads/cancels batches.
 * Live progress arrives over the realtime channel (see `useBatchProgress`).
 */
import { getFreshIdToken } from './authToken';
import { getAppCheckHeaderToken } from './appCheck';
import { AVATAR_API_URL } from './avatarApi';

function apiBase(): string {
  try {
    return `${new URL(AVATAR_API_URL).origin}/api`;
  } catch {
    return 'http://localhost:4000/api';
  }
}

export interface AvatarJobSpec {
  prompt: string;
  model?: string;
  referenceImage?: string;
}

export interface BatchState {
  id: string;
  userId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  progress: number;
  jobs?: Array<{
    id: string;
    status: string;
    prompt: string;
    imageUrl: string | null;
    error: string | null;
  }>;
}

async function authHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${await getFreshIdToken(undefined, forceRefresh)}`,
  };

  const appCheckToken = await getAppCheckHeaderToken();
  if (appCheckToken) {
    headers['X-Firebase-AppCheck'] = appCheckToken;
  }

  return headers;
}

async function parseError(response: Response): Promise<string> {
  const data = await response.json().catch(() => ({}));
  return typeof data.error === 'string' ? data.error : `Request failed: ${response.statusText}`;
}

/** Creates a batch of avatar jobs. Returns the initial batch state (202 Accepted). */
export async function createBatch(
  jobs: AvatarJobSpec[],
  options: { referenceImage?: string } = {}
): Promise<BatchState> {
  const headers = { 'Content-Type': 'application/json', ...(await authHeaders()) };

  const response = await fetch(`${apiBase()}/batches`, {
    method: 'POST',
    credentials: 'omit',
    headers,
    body: JSON.stringify({ jobs, ...(options.referenceImage ? { referenceImage: options.referenceImage } : {}) }),
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.json();
}

/** Fetches the current state (and jobs) of a batch. */
export async function getBatch(batchId: string): Promise<BatchState> {
  const response = await fetch(`${apiBase()}/batches/${encodeURIComponent(batchId)}`, {
    method: 'GET',
    credentials: 'omit',
    headers: await authHeaders(),
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.json();
}

/** Requests cancellation of a batch. */
export async function cancelBatch(batchId: string): Promise<void> {
  const response = await fetch(`${apiBase()}/batches/${encodeURIComponent(batchId)}`, {
    method: 'DELETE',
    credentials: 'omit',
    headers: await authHeaders(),
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }
}
