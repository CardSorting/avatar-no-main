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
const MAX_PROGRAMMATIC_VARIABLES = 20;
const MAX_PROGRAMMATIC_VALUES_PER_VARIABLE = 100;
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

export type ProgrammaticVariableValue = string | number | boolean;
export type ProgrammaticVariables =
  | Record<string, ProgrammaticVariableValue | ProgrammaticVariableValue[]>
  | Array<{ name: string; values: ProgrammaticVariableValue | ProgrammaticVariableValue[] }>;

export type ProgrammaticPromptPart = string | { text: string };
export type ProgrammaticMatrixStrategy = 'cartesian' | 'matrix' | 'zip' | 'paired';

export interface ProgrammaticBatchRecipe {
  promptTemplate?: string;
  template?: string;
  prompt?: string;
  basePrompt?: string;
  promptParts?: ProgrammaticPromptPart[];
  promptPrefix?: string;
  promptSuffix?: string;
  promptSeparator?: string;
  matrixStrategy?: ProgrammaticMatrixStrategy;
  strategy?: ProgrammaticMatrixStrategy;
  expansion?: ProgrammaticMatrixStrategy;
  variables?: ProgrammaticVariables;
  variants?: number;
  repeat?: number;
  repeats?: number;
  count?: number;
  model?: string;
  referenceImage?: string;
}

export interface ProgrammaticBatchRecipeSet {
  defaults?: Omit<ProgrammaticBatchRecipe, 'variants' | 'repeat' | 'repeats' | 'count'>;
  recipes: ProgrammaticBatchRecipe[];
}

export type ProgrammaticBatchInput =
  | ProgrammaticBatchRecipe
  | ProgrammaticBatchRecipe[]
  | ProgrammaticBatchRecipeSet;

export interface ProgrammaticBatchPreview {
  totalJobs: number;
  sampleJobs: Array<{
    prompt: string;
    model?: string;
    referenceImage: null;
  }>;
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
  const variables = variableEntries(recipe.variables);
  const strategy = matrixStrategy(recipe);
  const combinations =
    strategy === 'zip'
      ? zipCombinationCount(variables)
      : variables.reduce<number>((total, variable) => total * variable.values.length, 1);

  return combinations * variantCount(recipe);
}

function programmaticRecipes(input: ProgrammaticBatchInput): ProgrammaticBatchRecipe[] {
  if (Array.isArray(input)) {
    return input;
  }
  if ('recipes' in input) {
    return input.recipes.map((recipe) => applyRecipeDefaults(input.defaults, recipe));
  }
  return [input];
}

function applyRecipeDefaults(
  defaults: ProgrammaticBatchRecipeSet['defaults'] | undefined,
  recipe: ProgrammaticBatchRecipe
): ProgrammaticBatchRecipe {
  if (!defaults) {
    return recipe;
  }

  const merged: ProgrammaticBatchRecipe = { ...defaults, ...recipe };
  const defaultVariables = defaults.variables;
  const recipeVariables = recipe.variables;

  if (defaultVariables && recipeVariables) {
    const recipeEntries = variableEntries(recipeVariables);
    const recipeNames = new Set(recipeEntries.map((entry) => entry.name));
    const defaultEntries = variableEntries(defaultVariables).filter((entry) => !recipeNames.has(entry.name));
    merged.variables = [...defaultEntries, ...recipeEntries];
  }

  return merged;
}

function variableEntries(variables: ProgrammaticVariables | undefined): Array<{ name: string; values: ProgrammaticVariableValue[] }> {
  if (!variables) {
    return [];
  }

  const entries = Array.isArray(variables)
    ? variables
    : Object.entries(variables).map(([name, values]) => ({ name, values }));

  return entries.map(({ name, values }) => ({
    name,
    values: Array.isArray(values) ? values : [values],
  }));
}

function variantCount(recipe: ProgrammaticBatchRecipe): number {
  return recipe.variants ?? recipe.repeat ?? recipe.repeats ?? recipe.count ?? 1;
}

function matrixStrategy(recipe: ProgrammaticBatchRecipe): 'cartesian' | 'zip' | 'invalid' {
  const strategy = recipe.matrixStrategy ?? recipe.strategy ?? recipe.expansion ?? 'cartesian';

  if (strategy === 'matrix') return 'cartesian';
  if (strategy === 'paired') return 'zip';
  if (strategy === 'cartesian' || strategy === 'zip') return strategy;
  return 'invalid';
}

function zipCombinationCount(variables: Array<{ name: string; values: ProgrammaticVariableValue[] }>): number {
  if (variables.length === 0) {
    return 1;
  }
  assertZipVariables(variables);
  return variables[0]?.values.length ?? 1;
}

function assertZipVariables(variables: Array<{ name: string; values: ProgrammaticVariableValue[] }>): void {
  if (variables.length === 0) {
    return;
  }
  const expected = variables[0].values.length;
  if (variables.some((variable) => variable.values.length !== expected)) {
    throw new Error('Programmatic generation zip variables must have the same number of values.');
  }
}

function assertProgrammaticWithinMemoryBudget(
  input: ProgrammaticBatchInput,
  options: { referenceImage?: string }
): void {
  const recipes = programmaticRecipes(input);
  const totalJobs = recipes.reduce((total, recipe) => total + expandedProgrammaticJobCount(recipe), 0);

  if (totalJobs === 0) {
    throw new Error('A batch must contain at least one job.');
  }

  if (totalJobs > MAX_BATCH_JOBS) {
    throw new Error(`Batch exceeds the maximum of ${MAX_BATCH_JOBS} jobs.`);
  }

  for (const recipe of recipes) {
    const variables = variableEntries(recipe.variables);

    if (!hasPromptSource(recipe)) {
      throw new Error('Programmatic generation must include a prompt template.');
    }
    if (promptSourceLength(recipe) > MAX_BATCH_PROMPT_CHARS) {
      throw new Error(`Batch prompt templates must be under ${MAX_BATCH_PROMPT_CHARS.toLocaleString()} characters.`);
    }
    const variants = variantCount(recipe);
    if (!Number.isInteger(variants) || variants < 1) {
      throw new Error('Programmatic generation variants must be a positive integer.');
    }
    const strategy = matrixStrategy(recipe);
    if (strategy === 'invalid') {
      throw new Error('Programmatic generation matrix strategy must be cartesian or zip.');
    }
    if (strategy === 'zip') {
      assertZipVariables(variables);
    }
    if (variables.length > MAX_PROGRAMMATIC_VARIABLES) {
      throw new Error('Programmatic generation has too many variables.');
    }
    if (new Set(variables.map((variable) => variable.name)).size !== variables.length) {
      throw new Error('Programmatic generation variable names must be unique.');
    }
    for (const variable of variables) {
      if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(variable.name)) {
        throw new Error('Programmatic generation variable names may only contain letters, numbers, dot, underscore, and dash.');
      }
      if (variable.values.length === 0 || variable.values.length > MAX_PROGRAMMATIC_VALUES_PER_VARIABLE) {
        throw new Error('Programmatic generation has too many values for a variable.');
      }
      for (const value of variable.values) {
        if (String(value).trim().length === 0) {
          throw new Error('Programmatic generation variables must not be blank.');
        }
        if (String(value).length > MAX_BATCH_PROMPT_CHARS) {
          throw new Error(`Programmatic generation variable values must be under ${MAX_BATCH_PROMPT_CHARS.toLocaleString()} characters.`);
        }
      }
    }
    if (recipe.referenceImage && recipe.referenceImage.length > MAX_BATCH_REFERENCE_IMAGE_CHARS) {
      throw new Error('Reference image is too large for queued processing.');
    }
  }

  if (options.referenceImage && options.referenceImage.length > MAX_BATCH_REFERENCE_IMAGE_CHARS) {
    throw new Error('Reference image is too large for queued processing.');
  }
}

function hasPromptSource(recipe: ProgrammaticBatchRecipe): boolean {
  if (recipe.promptTemplate?.trim() || recipe.template?.trim() || recipe.prompt?.trim() || recipe.basePrompt?.trim()) {
    return true;
  }

  return Array.isArray(recipe.promptParts) && recipe.promptParts.some((part) => promptPartText(part).trim());
}

function promptSourceLength(recipe: ProgrammaticBatchRecipe): number {
  const parts = [
    recipe.promptTemplate,
    recipe.template,
    recipe.prompt,
    recipe.basePrompt,
    recipe.promptPrefix,
    recipe.promptSuffix,
    ...(recipe.promptParts ?? []).map(promptPartText),
  ];

  return parts.reduce((total, part) => total + (part?.length ?? 0), 0);
}

function promptPartText(part: ProgrammaticPromptPart): string {
  return typeof part === 'string' ? part : part.text ?? '';
}

/** Creates a batch of avatar jobs. Returns the initial batch state (202 Accepted). */
export interface BatchCreateOptions {
  referenceImage?: string;
  idempotencyKey?: string;
}

export interface ProgrammaticBatchCreateOptions extends BatchCreateOptions {}

export interface ProgrammaticBatchPreviewOptions {
  referenceImage?: string;
  sampleLimit?: number;
}

export async function createBatch(
  jobs: AvatarJobSpec[],
  options: BatchCreateOptions = {}
): Promise<BatchState> {
  assertBatchWithinMemoryBudget(jobs, options);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(await authHeaders()) };
  if (options.idempotencyKey?.trim()) {
    headers['Idempotency-Key'] = options.idempotencyKey.trim();
  }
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
  input: ProgrammaticBatchInput,
  options: ProgrammaticBatchCreateOptions = {}
): Promise<BatchState> {
  assertProgrammaticWithinMemoryBudget(input, options);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(await authHeaders()) };
  if (options.idempotencyKey?.trim()) {
    headers['Idempotency-Key'] = options.idempotencyKey.trim();
  }
  const body = JSON.stringify({
    programmatic: input,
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

/** Expands and validates a programmatic batch without creating or dispatching jobs. */
export async function previewProgrammaticBatch(
  input: ProgrammaticBatchInput,
  options: ProgrammaticBatchPreviewOptions = {}
): Promise<ProgrammaticBatchPreview> {
  assertProgrammaticWithinMemoryBudget(input, options);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(await authHeaders()) };
  const body = JSON.stringify({
    programmatic: input,
    ...(options.referenceImage ? { referenceImage: options.referenceImage } : {}),
    ...(options.sampleLimit !== undefined ? { sampleLimit: options.sampleLimit } : {}),
  });

  const response = await fetch(`${apiBase()}/batches/preview`, {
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
