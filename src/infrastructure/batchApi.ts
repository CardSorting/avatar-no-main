/**
 * Client for the Phoenix batch-orchestration endpoints.
 *
 * Phoenix owns batch state; this client just creates/reads/cancels batches.
 * Live progress arrives over the realtime channel (see `useBatchProgress`).
 */
import { getFreshIdToken } from './authToken';
import { getAppCheckHeaderToken } from './appCheck';

const MAX_BATCH_JOBS = 100;
const MAX_BATCH_PROMPT_CHARS = 4000;
const MAX_BATCH_REFERENCE_IMAGE_CHARS = 12_000_000;
const DEFAULT_BATCH_API_BASE = 'http://localhost:4000/api';

const AVATAR_BACKEND_URL =
  process.env.NEXT_PUBLIC_AVATAR_API_URL || DEFAULT_BATCH_API_BASE;

function apiBase(): string {
  try {
    const parsed = new URL(AVATAR_BACKEND_URL);
    if (parsed.pathname.endsWith('/api/avatar')) {
      return `${parsed.origin}/api`;
    }
    if (parsed.pathname.endsWith('/api')) {
      return `${parsed.origin}${parsed.pathname}`;
    }
    return `${parsed.origin}/api`;
  } catch {
    return DEFAULT_BATCH_API_BASE;
  }
}

export interface AvatarJobSpec {
  prompt: string;
  model?: string;
  referenceImage?: string;
}

export interface ProgrammaticBatchRecipe {
  promptTemplate: string;
  variables?: Record<string, string | number | boolean | Array<string | number | boolean>>;
  variants?: number;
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

function assertBatchWithinMemoryBudget(jobs: AvatarJobSpec[], options: { referenceImage?: string }): void {
  if (jobs.length === 0) {
    throw new Error('A batch must contain at least one job.');
  }

  if (jobs.length > MAX_BATCH_JOBS) {
    throw new Error(`Batch exceeds the maximum of ${MAX_BATCH_JOBS} jobs.`);
  }

  for (const job of jobs) {
    if (!job.prompt?.trim()) {
      throw new Error('Every batch job must include a prompt.');
    }
    if (job.prompt.length > MAX_BATCH_PROMPT_CHARS) {
      throw new Error(`Batch prompts must be under ${MAX_BATCH_PROMPT_CHARS.toLocaleString()} characters.`);
    }
    if (job.referenceImage && job.referenceImage.length > MAX_BATCH_REFERENCE_IMAGE_CHARS) {
      throw new Error('Reference image is too large for queued processing.');
    }
  }

  if (options.referenceImage && options.referenceImage.length > MAX_BATCH_REFERENCE_IMAGE_CHARS) {
    throw new Error('Reference image is too large for queued processing.');
  }
}

function expandedProgrammaticJobCount(recipe: ProgrammaticBatchRecipe): number {
  const variables = recipe.variables ?? {};
  const combinations = Object.values(variables).reduce<number>((total, value) => {
    return total * (Array.isArray(value) ? value.length : 1);
  }, 1);

  return combinations * (recipe.variants ?? 1);
}

function assertProgrammaticWithinMemoryBudget(
  recipeOrRecipes: ProgrammaticBatchRecipe | ProgrammaticBatchRecipe[],
  options: { referenceImage?: string }
): void {
  const recipes = Array.isArray(recipeOrRecipes) ? recipeOrRecipes : [recipeOrRecipes];
  const totalJobs = recipes.reduce((total, recipe) => total + expandedProgrammaticJobCount(recipe), 0);

  if (totalJobs === 0) {
    throw new Error('A batch must contain at least one job.');
  }

  if (totalJobs > MAX_BATCH_JOBS) {
    throw new Error(`Batch exceeds the maximum of ${MAX_BATCH_JOBS} jobs.`);
  }

  for (const recipe of recipes) {
    if (!recipe.promptTemplate?.trim()) {
      throw new Error('Programmatic generation must include a prompt template.');
    }
    if (recipe.promptTemplate.length > MAX_BATCH_PROMPT_CHARS) {
      throw new Error(`Batch prompt templates must be under ${MAX_BATCH_PROMPT_CHARS.toLocaleString()} characters.`);
    }
    if (recipe.variants !== undefined && (!Number.isInteger(recipe.variants) || recipe.variants < 1)) {
      throw new Error('Programmatic generation variants must be a positive integer.');
    }
    if (recipe.referenceImage && recipe.referenceImage.length > MAX_BATCH_REFERENCE_IMAGE_CHARS) {
      throw new Error('Reference image is too large for queued processing.');
    }
  }

  if (options.referenceImage && options.referenceImage.length > MAX_BATCH_REFERENCE_IMAGE_CHARS) {
    throw new Error('Reference image is too large for queued processing.');
  }
}

/** Creates a batch of avatar jobs. Returns the initial batch state (202 Accepted). */
export async function createBatch(
  jobs: AvatarJobSpec[],
  options: { referenceImage?: string } = {}
): Promise<BatchState> {
  assertBatchWithinMemoryBudget(jobs, options);
  const headers = { 'Content-Type': 'application/json', ...(await authHeaders()) };
  const body = JSON.stringify({
    jobs,
    ...(options.referenceImage ? { referenceImage: options.referenceImage } : {}),
  });

  const response = await fetch(`${apiBase()}/batches`, {
    method: 'POST',
    credentials: 'omit',
    headers,
    body,
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  return response.json();
}

/** Creates a batch by expanding prompt templates and variable matrices on the backend. */
export async function createProgrammaticBatch(
  recipeOrRecipes: ProgrammaticBatchRecipe | ProgrammaticBatchRecipe[],
  options: { referenceImage?: string } = {}
): Promise<BatchState> {
  assertProgrammaticWithinMemoryBudget(recipeOrRecipes, options);
  const headers = { 'Content-Type': 'application/json', ...(await authHeaders()) };
  const body = JSON.stringify({
    programmatic: recipeOrRecipes,
    ...(options.referenceImage ? { referenceImage: options.referenceImage } : {}),
  });

  const response = await fetch(`${apiBase()}/batches`, {
    method: 'POST',
    credentials: 'omit',
    headers,
    body,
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
