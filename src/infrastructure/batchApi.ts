/**
 * Client for the Phoenix batch-orchestration endpoints.
 *
 * Phoenix owns batch state; this client just creates/reads/cancels batches.
 * Live progress arrives over the realtime channel (see `useBatchProgress`).
 */
import type { GachaTier } from '../domain/models/Avatar';
import { getFreshIdToken } from './authToken';
import { getAppCheckHeaderToken } from './appCheck';

export interface BatchLimitsConfig {
  maxBatchJobs: number;
  maxCollectionTiers: number;
  maxEditsPerTier: number;
  maxPromptChars: number;
}

export const DEFAULT_BATCH_LIMITS: BatchLimitsConfig = {
  maxBatchJobs: 100,
  maxCollectionTiers: 8,
  maxEditsPerTier: 50,
  maxPromptChars: 4000,
};

let configuredLimits: BatchLimitsConfig = { ...DEFAULT_BATCH_LIMITS };

/** Override client-side validation caps (e.g. after fetching server limits). */
export function configureBatchLimits(limits: Partial<BatchLimitsConfig>): void {
  configuredLimits = { ...configuredLimits, ...limits };
}

export function getConfiguredBatchLimits(): BatchLimitsConfig {
  return { ...configuredLimits };
}

export interface BatchLimitsResponse {
  maxJobsPerBatch: number;
  maxCollectionTiers: number;
  maxEditsPerTier: number;
  maxPromptChars: number;
  maxGlobalConcurrency: number;
  maxPerUserConcurrency: number;
  subscriptionTier: string;
}

const MAX_BATCH_REFERENCE_IMAGE_CHARS = 12_000_000;
const MAX_PROGRAMMATIC_VARIABLES = 20;
const MAX_PROGRAMMATIC_VALUES_PER_VARIABLE = 100;
const MAX_PROGRAMMATIC_MATRIX_ROWS = 100;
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
  styleEdits?: AvatarStyleEditSpec[];
}

export interface AvatarStyleEditSpec {
  id: string;
  prompt: string;
  model?: string;
  parentStyleId?: string;
}

export interface AvatarProceduralStyleEditPlan {
  count?: number;
  variants?: number;
  edits?: number;
  styles?: number;
  brief?: string;
  objective?: string;
  style?: string;
  composition?: string;
  flow?: string;
  constraints?: string | string[];
  dimensions?: string[];
  idPrefix?: string;
  model?: string;
  referenceParent?: boolean;
}

export type ProgrammaticVariableValue = string | number | boolean;
export type ProgrammaticVariables =
  | Record<string, ProgrammaticVariableValue | ProgrammaticVariableValue[]>
  | Array<{ name: string; values: ProgrammaticVariableValue | ProgrammaticVariableValue[] }>;

export type ProgrammaticPromptPart = string | { text: string };
export type ProgrammaticMatrixStrategy = 'cartesian' | 'matrix' | 'zip' | 'paired';
export type ProgrammaticMatrixRow = Record<string, ProgrammaticVariableValue>;
export interface CollectionTierPlan {
  tier?: number;
  depth?: number;
  parentTier?: number;
  parent?: number;
  styleEdits?: AvatarStyleEditSpec[];
  edits?: AvatarStyleEditSpec[];
  styleEditRecipe?: AvatarStyleEditRecipe;
  editRecipe?: AvatarStyleEditRecipe;
  styleEditRecipes?: AvatarStyleEditRecipe[];
  editRecipes?: AvatarStyleEditRecipe[];
  styleEditSet?: AvatarStyleEditRecipeSet;
  editSet?: AvatarStyleEditRecipeSet;
  proceduralStyleEdits?: true | AvatarProceduralStyleEditPlan;
  proceduralEdits?: true | AvatarProceduralStyleEditPlan;
  styleEditGenerator?: true | AvatarProceduralStyleEditPlan;
  editGenerator?: true | AvatarProceduralStyleEditPlan;
}

export interface ProceduralPromptPlan {
  count?: number;
  variants?: number;
  brief?: string;
  objective?: string;
  subject?: string;
  audience?: string;
  style?: string;
  composition?: string;
  flow?: string;
  mood?: string;
  constraints?: string | string[];
  styleEdits?: AvatarStyleEditSpec[];
  edits?: AvatarStyleEditSpec[];
  styleEditRecipe?: AvatarStyleEditRecipe;
  editRecipe?: AvatarStyleEditRecipe;
  styleEditRecipes?: AvatarStyleEditRecipe[];
  editRecipes?: AvatarStyleEditRecipe[];
  styleEditSet?: AvatarStyleEditRecipeSet;
  editSet?: AvatarStyleEditRecipeSet;
  proceduralStyleEdits?: true | AvatarProceduralStyleEditPlan;
  proceduralEdits?: true | AvatarProceduralStyleEditPlan;
  styleEditGenerator?: true | AvatarProceduralStyleEditPlan;
  editGenerator?: true | AvatarProceduralStyleEditPlan;
  collectionTiers?: CollectionTierPlan[];
  styleEditTiers?: CollectionTierPlan[];
  editTiers?: CollectionTierPlan[];
}

export interface AvatarStyleEditRecipe {
  id?: string;
  styleId?: string;
  idTemplate?: string;
  styleIdTemplate?: string;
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
  matrix?: ProgrammaticMatrix;
  include?: ProgrammaticMatrixRow[];
  exclude?: ProgrammaticMatrixRow[];
  variants?: number;
  repeat?: number;
  repeats?: number;
  count?: number;
  model?: string;
}

export interface AvatarStyleEditRecipeSet {
  defaults?: AvatarStyleEditRecipe;
  editDefaults?: AvatarStyleEditRecipe;
  recipes: AvatarStyleEditRecipe[];
}

export interface ProgrammaticMatrix {
  [key: string]:
    | ProgrammaticVariableValue
    | ProgrammaticVariableValue[]
    | ProgrammaticMatrixRow[]
    | ProgrammaticMatrixStrategy
    | undefined;
  include?: ProgrammaticMatrixRow[];
  exclude?: ProgrammaticMatrixRow[];
  strategy?: ProgrammaticMatrixStrategy;
}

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
  matrix?: ProgrammaticMatrix;
  include?: ProgrammaticMatrixRow[];
  exclude?: ProgrammaticMatrixRow[];
  styleEdits?: AvatarStyleEditSpec[];
  edits?: AvatarStyleEditSpec[];
  styleEditRecipe?: AvatarStyleEditRecipe;
  editRecipe?: AvatarStyleEditRecipe;
  styleEditRecipes?: AvatarStyleEditRecipe[];
  editRecipes?: AvatarStyleEditRecipe[];
  styleEditSet?: AvatarStyleEditRecipeSet;
  editSet?: AvatarStyleEditRecipeSet;
  proceduralStyleEdits?: true | AvatarProceduralStyleEditPlan;
  proceduralEdits?: true | AvatarProceduralStyleEditPlan;
  styleEditGenerator?: true | AvatarProceduralStyleEditPlan;
  editGenerator?: true | AvatarProceduralStyleEditPlan;
  collectionTiers?: CollectionTierPlan[];
  styleEditTiers?: CollectionTierPlan[];
  editTiers?: CollectionTierPlan[];
  procedural?: boolean | ProceduralPromptPlan;
  generatePrompts?: boolean;
  promptGenerator?: ProceduralPromptPlan;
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

export interface CollectionBudgetSummary {
  maxJobsPerBatch: number;
  maxCollectionTiers: number;
  maxEditsPerTier: number;
  totalJobs: number;
  jobsRemaining: number;
  jobsPerAvatar: number;
  avatarCount: number;
  utilization: number;
}

export interface CollectionQuotaWarning {
  severity: 'warning' | 'critical';
  code: string;
  message: string;
  current: number;
  limit: number;
  utilization: number;
  tier?: number;
}

export interface ProgrammaticBatchPreview {
  totalJobs: number;
  collectionSummary?: {
    totalEdits: number;
    maxTier: number;
    editsPerAvatar?: number;
    jobsPerAvatar?: number;
    tiers: Record<string, number>;
    warnings?: CollectionQuotaWarning[];
    budget?: CollectionBudgetSummary;
  };
  sampleJobs: Array<{
    prompt: string;
    model?: string;
    referenceImage: null;
    styleEdits?: AvatarStyleEditSpec[];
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
  webhookUrl?: string | null;
  collectionMetrics?: {
    totalEdits: number;
    maxTier: number;
    completedEdits: number;
    failedEdits: number;
    waitingEdits: number;
    runningEdits: number;
    tiers: Record<string, number>;
    tierProgress?: Record<
      string,
      {
        total: number;
        completed: number;
        failed: number;
        waiting: number;
        running: number;
      }
    >;
  };
  jobs?: Array<{
    id: string;
    status: string;
    kind?: 'base' | 'edit';
    prompt: string;
    imageUrl: string | null;
    error: string | null;
    parentJobId?: string | null;
    collectionId?: string | null;
    styleId?: string | null;
    styleTier?: number | null;
    gachaTier?: GachaTier | null;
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
  const data = await parseErrorPayload(response);
  return data.error;
}

export interface BatchApiErrorPayload {
  error: string;
  errorCode?: string;
  details?: Record<string, unknown>;
}

export class BatchApiError extends Error {
  readonly errorCode?: string;
  readonly details?: Record<string, unknown>;
  readonly status: number;

  constructor(status: number, payload: BatchApiErrorPayload) {
    super(payload.error);
    this.name = 'BatchApiError';
    this.status = status;
    this.errorCode = payload.errorCode;
    this.details = payload.details;
  }
}

async function parseErrorPayload(response: Response): Promise<BatchApiErrorPayload> {
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  const error =
    typeof data.error === 'string' ? data.error : `Request failed: ${response.statusText}`;

  return {
    error,
    errorCode: typeof data.errorCode === 'string' ? data.errorCode : undefined,
    details: typeof data.details === 'object' && data.details !== null ? (data.details as Record<string, unknown>) : undefined,
  };
}

async function raiseBatchApiError(response: Response): Promise<never> {
  throw new BatchApiError(response.status, await parseErrorPayload(response));
}

function assertBatchWithinMemoryBudget(jobs: AvatarJobSpec[], options: { referenceImage?: string }): void {
  if (jobs.length === 0) {
    throw new Error('A batch must contain at least one job.');
  }

  if (expandedExplicitJobCount(jobs) > configuredLimits.maxBatchJobs) {
    throw new Error(`Batch exceeds the maximum of ${configuredLimits.maxBatchJobs} jobs.`);
  }

  for (const job of jobs) {
    if (!job.prompt?.trim()) {
      throw new Error('Every batch job must include a prompt.');
    }
    if (job.prompt.length > configuredLimits.maxPromptChars) {
      throw new Error(`Batch prompts must be under ${configuredLimits.maxPromptChars.toLocaleString()} characters.`);
    }
    if (job.referenceImage && job.referenceImage.length > MAX_BATCH_REFERENCE_IMAGE_CHARS) {
      throw new Error('Reference image is too large for queued processing.');
    }
    assertStyleEditsWithinBudget(job.styleEdits);
  }

  if (options.referenceImage && options.referenceImage.length > MAX_BATCH_REFERENCE_IMAGE_CHARS) {
    throw new Error('Reference image is too large for queued processing.');
  }
}

function expandedExplicitJobCount(jobs: AvatarJobSpec[]): number {
  return jobs.reduce((total, job) => total + 1 + (job.styleEdits?.length ?? 0), 0);
}

function assertStyleEditsWithinBudget(edits: AvatarStyleEditSpec[] | undefined): void {
  if (!edits) return;
  const ids = new Set<string>();

  for (const edit of edits) {
    if (!/^[a-zA-Z0-9_.-]{1,80}$/.test(edit.id)) {
      throw new Error('Style edits must include a stable id using letters, numbers, dot, underscore, or dash.');
    }
    if (edit.parentStyleId && !/^[a-zA-Z0-9_.-]{1,80}$/.test(edit.parentStyleId)) {
      throw new Error('Style edit parentStyleId must use letters, numbers, dot, underscore, or dash.');
    }
    if (edit.parentStyleId === edit.id) {
      throw new Error('Style edits cannot reference themselves as parentStyleId.');
    }
    if (ids.has(edit.id)) {
      throw new Error('Style edit ids must be unique within each avatar collection.');
    }
    ids.add(edit.id);
    if (!edit.prompt?.trim()) {
      throw new Error('Style edits must include a prompt.');
    }
    if (edit.prompt.length > configuredLimits.maxPromptChars) {
      throw new Error(`Style edit prompts must be under ${configuredLimits.maxPromptChars.toLocaleString()} characters.`);
    }
  }

  for (const edit of edits) {
    if (edit.parentStyleId && !ids.has(edit.parentStyleId)) {
      throw new Error('Style edit parentStyleId must reference another edit id in the same collection.');
    }
  }

  assertStyleEditAcyclic(edits);
}

function assertStyleEditAcyclic(edits: AvatarStyleEditSpec[]): void {
  const idToParent = new Map(
    edits.map((edit) => [edit.id, edit.parentStyleId] as const).filter((entry): entry is [string, string] => Boolean(entry[1]))
  );

  const dfs = (id: string, stack: Set<string>): boolean => {
    if (stack.has(id)) return true;
    const parent = idToParent.get(id);
    if (!parent) return false;
    stack.add(id);
    return dfs(parent, stack);
  };

  if (edits.some((edit) => dfs(edit.id, new Set()))) {
    throw new Error('Style edit parentStyleId references must form an acyclic collection tree.');
  }
}

function collectionTiersFrom(container: StyleEditContainer | undefined): CollectionTierPlan[] | undefined {
  if (!container) return undefined;
  return container.collectionTiers ?? container.styleEditTiers ?? container.editTiers;
}

function normalizeTierNumber(value: number | undefined, fallback: number): number {
  return value ?? fallback;
}

function collectionTiersEditCount(tiers: CollectionTierPlan[]): number {
  const sorted = [...tiers].sort(
    (left, right) => normalizeTierNumber(left.tier ?? left.depth, 1) - normalizeTierNumber(right.tier ?? right.depth, 1)
  );

  let parentEditCount = 0;
  let totalEdits = 0;

  for (const tier of sorted) {
    const tierNum = normalizeTierNumber(tier.tier ?? tier.depth, 1);
    const perParent = styleEditContainerCount(tier);

    if (tierNum === 1) {
      totalEdits += perParent;
      parentEditCount = perParent;
      continue;
    }

    const parentTier = tier.parentTier ?? tier.parent;
    if (!parentTier || parentTier >= tierNum) {
      throw new Error('Collection tiers must reference a valid parent tier.');
    }

    const tierTotal = parentEditCount * perParent;
    totalEdits += tierTotal;
    parentEditCount = tierTotal;
  }

  return totalEdits;
}

function assertCollectionTiersWithinBudget(tiers: CollectionTierPlan[] | undefined): void {
  if (!tiers?.length) return;

  const tierNumbers = tiers.map((tier, index) => normalizeTierNumber(tier.tier ?? tier.depth, index + 1));
  if (new Set(tierNumbers).size !== tierNumbers.length) {
    throw new Error('Collection tier numbers must be unique.');
  }
  if (Math.min(...tierNumbers) !== 1) {
    throw new Error('Collection tiers must start at tier 1.');
  }
  if (Math.max(...tierNumbers) > configuredLimits.maxCollectionTiers || tiers.length > configuredLimits.maxCollectionTiers) {
    throw new Error(`Collection tiers cannot exceed ${configuredLimits.maxCollectionTiers} levels.`);
  }

  const sortedTierNumbers = [...tierNumbers].sort((left, right) => left - right);
  if (sortedTierNumbers.some((tier, index) => tier !== index + 1)) {
    throw new Error('Collection tier numbers must be contiguous from 1 (no skipped tier levels).');
  }

  for (const tier of tiers) {
    const tierNum = normalizeTierNumber(tier.tier ?? tier.depth, 1);
    const parentTier = tier.parentTier ?? tier.parent;
    if (tierNum === 1 && parentTier) {
      throw new Error('Tier 1 collection expansions must not declare a parent tier.');
    }
    if (tierNum > 1 && (!parentTier || parentTier >= tierNum)) {
      throw new Error('Collection tiers must reference a valid parent tier.');
    }
    if (styleEditContainerCount(tier) === 0) {
      throw new Error('Each collection tier must declare at least one style edit source.');
    }
    const tierSourceCount = styleEditContainerCount(tier);
    if (tierSourceCount > configuredLimits.maxEditsPerTier) {
      throw new Error(
        `Collection tier ${tierNum} declares ${tierSourceCount} edits, exceeding the ${configuredLimits.maxEditsPerTier}-edit per-tier limit.`
      );
    }
    assertStyleEditContainerWithinBudget(tier, { allowNestedTiers: false });
  }

  collectionTiersEditCount(tiers);

  const perAvatarEdits = collectionTiersEditCount(tiers);
  if (perAvatarEdits > configuredLimits.maxEditsPerTier * configuredLimits.maxCollectionTiers) {
    throw new Error('Collection tier expansion exceeds the per-avatar edit volume limit.');
  }
}

function hasTopLevelStyleExpansion(container: StyleEditContainer): boolean {
  return (
    (container.styleEdits?.length ?? 0) > 0 ||
    (container.edits?.length ?? 0) > 0 ||
    Boolean(container.styleEditRecipe) ||
    Boolean(container.editRecipe) ||
    (container.styleEditRecipes?.length ?? 0) > 0 ||
    (container.editRecipes?.length ?? 0) > 0 ||
    Boolean(container.styleEditSet) ||
    Boolean(container.editSet) ||
    Boolean(container.proceduralStyleEdits) ||
    Boolean(container.proceduralEdits) ||
    Boolean(container.styleEditGenerator) ||
    Boolean(container.editGenerator)
  );
}

function assertNoConflictingCollectionConfig(container: StyleEditContainer | undefined): void {
  if (!container) return;
  if (collectionTiersFrom(container)?.length && hasTopLevelStyleExpansion(container)) {
    throw new Error('Use either collectionTiers or top-level style edit sources, not both.');
  }
}

function expandedProgrammaticJobCount(recipe: ProgrammaticBatchRecipe): number {
  const jobsPerAvatar = 1 + styleEditCount(recipe);

  if (isProceduralRecipe(recipe)) {
    return variantCount(recipe) * jobsPerAvatar;
  }

  const variables = variableEntries(variableSource(recipe));
  const strategy = matrixStrategy(recipe);
  const baseCombinations =
    strategy === 'zip'
      ? zipCombinations(variables)
      : cartesianCombinations(variables);
  const combinations = applyMatrixRows(baseCombinations, includeRows(recipe), excludeRows(recipe));

  return combinations.length * variantCount(recipe) * jobsPerAvatar;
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

type MatrixRecipeLike = {
  variables?: ProgrammaticVariables;
  matrix?: ProgrammaticMatrix;
};

function variableSource(recipe: MatrixRecipeLike): ProgrammaticVariables | undefined {
  if (recipe.variables) {
    return recipe.variables;
  }

  if (!recipe.matrix) {
    return undefined;
  }

  const { include: _include, exclude: _exclude, strategy: _strategy, ...axes } = recipe.matrix;
  return axes as Record<string, ProgrammaticVariableValue | ProgrammaticVariableValue[]>;
}

type VariantRecipeLike = {
  variants?: number;
  repeat?: number;
  repeats?: number;
  count?: number;
  procedural?: boolean | ProceduralPromptPlan;
  promptGenerator?: ProceduralPromptPlan;
};

function variantCount(recipe: VariantRecipeLike): number {
  return (
    recipe.variants ??
    recipe.repeat ??
    recipe.repeats ??
    recipe.count ??
    nestedProceduralCount(recipe) ??
    1
  );
}

function nestedProceduralCount(recipe: ProgrammaticBatchRecipe): number | undefined {
  if (typeof recipe.procedural === 'object') {
    return recipe.procedural.count ?? recipe.procedural.variants;
  }
  return recipe.promptGenerator?.count ?? recipe.promptGenerator?.variants;
}

type MatrixStrategyRecipeLike = {
  matrixStrategy?: ProgrammaticMatrixStrategy;
  strategy?: ProgrammaticMatrixStrategy;
  expansion?: ProgrammaticMatrixStrategy;
  matrix?: ProgrammaticMatrix;
};

function matrixStrategy(recipe: MatrixStrategyRecipeLike): 'cartesian' | 'zip' | 'invalid' {
  const strategy = recipe.matrixStrategy ?? recipe.strategy ?? recipe.expansion ?? recipe.matrix?.strategy ?? 'cartesian';

  if (strategy === 'matrix') return 'cartesian';
  if (strategy === 'paired') return 'zip';
  if (strategy === 'cartesian' || strategy === 'zip') return strategy;
  return 'invalid';
}

function cartesianCombinations(variables: Array<{ name: string; values: ProgrammaticVariableValue[] }>): ProgrammaticMatrixRow[] {
  return variables.reduce<ProgrammaticMatrixRow[]>(
    (rows, variable) =>
      rows.flatMap((row) =>
        variable.values.map((value) => ({
          ...row,
          [variable.name]: value,
        }))
      ),
    [{}]
  );
}

function zipCombinations(variables: Array<{ name: string; values: ProgrammaticVariableValue[] }>): ProgrammaticMatrixRow[] {
  if (variables.length === 0) {
    return [{}];
  }
  assertZipVariables(variables);
  const count = variables[0]?.values.length ?? 1;
  return Array.from({ length: count }, (_, index) =>
    Object.fromEntries(variables.map((variable) => [variable.name, variable.values[index]]))
  );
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

type MatrixRowsRecipeLike = {
  include?: ProgrammaticMatrixRow[];
  exclude?: ProgrammaticMatrixRow[];
  matrix?: ProgrammaticMatrix;
};

function includeRows(recipe: MatrixRowsRecipeLike): ProgrammaticMatrixRow[] {
  return recipe.include ?? recipe.matrix?.include ?? [];
}

function excludeRows(recipe: MatrixRowsRecipeLike): ProgrammaticMatrixRow[] {
  return recipe.exclude ?? recipe.matrix?.exclude ?? [];
}

function applyMatrixRows(
  combinations: ProgrammaticMatrixRow[],
  include: ProgrammaticMatrixRow[],
  exclude: ProgrammaticMatrixRow[]
): ProgrammaticMatrixRow[] {
  const base = combinations
    .filter((combination) => !exclude.some((row) => rowMatches(row, combination)))
    .filter((combination) => !(include.length > 0 && Object.keys(combination).length === 0));

  return base.concat(include);
}

function rowMatches(row: ProgrammaticMatrixRow, combination: ProgrammaticMatrixRow): boolean {
  return Object.entries(row).every(([key, value]) => combination[key] === value);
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

  if (totalJobs > configuredLimits.maxBatchJobs) {
    throw new Error(`Batch exceeds the maximum of ${configuredLimits.maxBatchJobs} jobs.`);
  }

  for (const recipe of recipes) {
    const procedural = isProceduralRecipe(recipe);
    const variables = variableEntries(variableSource(recipe));
    const include = includeRows(recipe);
    const exclude = excludeRows(recipe);
    assertStyleEditContainerWithinBudget(recipe, { allowNestedTiers: true });
    assertNoConflictingCollectionConfig(recipe);
    if (typeof recipe.procedural === 'object') {
      assertStyleEditContainerWithinBudget(recipe.procedural, { allowNestedTiers: true });
      assertNoConflictingCollectionConfig(recipe.procedural);
    }
    assertStyleEditContainerWithinBudget(recipe.promptGenerator, { allowNestedTiers: true });
    assertNoConflictingCollectionConfig(recipe.promptGenerator);
    assertCollectionTiersWithinBudget(collectionTiersFrom(recipe));

    if (!procedural && !hasPromptSource(recipe)) {
      throw new Error('Programmatic generation must include a prompt template.');
    }
    if (promptSourceLength(recipe) > configuredLimits.maxPromptChars) {
      throw new Error(`Batch prompt templates must be under ${configuredLimits.maxPromptChars.toLocaleString()} characters.`);
    }
    const variants = variantCount(recipe);
    if (!Number.isInteger(variants) || variants < 1) {
      throw new Error('Programmatic generation variants must be a positive integer.');
    }
    if (procedural) {
      continue;
    }
    const strategy = matrixStrategy(recipe);
    if (strategy === 'invalid') {
      throw new Error('Programmatic generation matrix strategy must be cartesian or zip.');
    }
    if (strategy === 'zip') {
      assertZipVariables(variables);
    }
    assertMatrixRows(include, 'include');
    assertMatrixRows(exclude, 'exclude');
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
        if (String(value).length > configuredLimits.maxPromptChars) {
          throw new Error(`Programmatic generation variable values must be under ${configuredLimits.maxPromptChars.toLocaleString()} characters.`);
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

function assertMatrixRows(rows: ProgrammaticMatrixRow[], label: string): void {
  if (rows.length > MAX_PROGRAMMATIC_MATRIX_ROWS) {
    throw new Error(`Programmatic generation has too many ${label} rows.`);
  }

  for (const row of rows) {
    const entries = Object.entries(row);
    if (entries.length === 0) {
      throw new Error(`Programmatic generation ${label} rows must not be empty.`);
    }
    for (const [name, value] of entries) {
      if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(name)) {
        throw new Error('Programmatic generation variable names may only contain letters, numbers, dot, underscore, and dash.');
      }
      if (!['string', 'number', 'boolean'].includes(typeof value) || String(value).trim().length === 0) {
        throw new Error(`Programmatic generation ${label} rows must contain scalar values.`);
      }
      if (String(value).length > configuredLimits.maxPromptChars) {
        throw new Error(`Programmatic generation ${label} row values must be under ${configuredLimits.maxPromptChars.toLocaleString()} characters.`);
      }
    }
  }
}

type PromptRecipeLike = {
  promptTemplate?: string;
  template?: string;
  prompt?: string;
  basePrompt?: string;
  promptParts?: ProgrammaticPromptPart[];
  promptPrefix?: string;
  promptSuffix?: string;
};

function hasPromptSource(recipe: PromptRecipeLike): boolean {
  if (recipe.promptTemplate?.trim() || recipe.template?.trim() || recipe.prompt?.trim() || recipe.basePrompt?.trim()) {
    return true;
  }

  return Array.isArray(recipe.promptParts) && recipe.promptParts.some((part) => promptPartText(part).trim());
}

function isProceduralRecipe(recipe: ProgrammaticBatchRecipe): boolean {
  return (
    recipe.procedural === true ||
    typeof recipe.procedural === 'object' ||
    recipe.generatePrompts === true ||
    Boolean(recipe.promptGenerator)
  );
}

function styleEditCount(recipe: ProgrammaticBatchRecipe): number {
  const tierSources = [
    collectionTiersFrom(recipe),
    typeof recipe.procedural === 'object' ? collectionTiersFrom(recipe.procedural) : undefined,
    collectionTiersFrom(recipe.promptGenerator),
  ].filter((tiers): tiers is CollectionTierPlan[] => Boolean(tiers?.length));

  if (tierSources.length > 0) {
    return collectionTiersEditCount(tierSources[0]);
  }

  return (
    styleEditContainerCount(recipe) +
    (typeof recipe.procedural === 'object' ? styleEditContainerCount(recipe.procedural) : 0) +
    styleEditContainerCount(recipe.promptGenerator)
  );
}

type StyleEditContainer = Pick<
  ProgrammaticBatchRecipe,
  | 'styleEdits'
  | 'edits'
  | 'styleEditRecipe'
  | 'editRecipe'
  | 'styleEditRecipes'
  | 'editRecipes'
  | 'styleEditSet'
  | 'editSet'
  | 'proceduralStyleEdits'
  | 'proceduralEdits'
  | 'styleEditGenerator'
  | 'editGenerator'
  | 'collectionTiers'
  | 'styleEditTiers'
  | 'editTiers'
>;

function styleEditContainerCount(container: StyleEditContainer | undefined): number {
  if (!container) return 0;
  return (
    (container.styleEdits?.length ?? 0) +
    (container.edits?.length ?? 0) +
    styleEditRecipeCount(container.styleEditRecipe) +
    styleEditRecipeCount(container.editRecipe) +
    (container.styleEditRecipes ?? []).reduce((total, recipe) => total + styleEditRecipeCount(recipe), 0) +
    (container.editRecipes ?? []).reduce((total, recipe) => total + styleEditRecipeCount(recipe), 0) +
    styleEditSetCount(container.styleEditSet) +
    styleEditSetCount(container.editSet) +
    proceduralStyleEditCount(container.proceduralStyleEdits) +
    proceduralStyleEditCount(container.proceduralEdits) +
    proceduralStyleEditCount(container.styleEditGenerator) +
    proceduralStyleEditCount(container.editGenerator)
  );
}

function styleEditSetCount(set: AvatarStyleEditRecipeSet | undefined): number {
  if (!set) return 0;
  const defaults = set.defaults ?? set.editDefaults;
  return set.recipes.reduce((total, recipe) => total + styleEditRecipeCount(applyStyleEditDefaults(defaults, recipe)), 0);
}

function styleEditRecipeCount(recipe: AvatarStyleEditRecipe | undefined): number {
  if (!recipe) return 0;
  const variables = variableEntries(variableSource(recipe));
  const strategy = matrixStrategy(recipe);
  const combinations =
    strategy === 'zip'
      ? zipCombinations(variables)
      : applyMatrixRows(cartesianCombinations(variables), includeRows(recipe), excludeRows(recipe));
  const rows = strategy === 'zip' ? applyMatrixRows(combinations, includeRows(recipe), excludeRows(recipe)) : combinations;
  return rows.length * variantCount(recipe);
}

function proceduralStyleEditCount(plan: true | AvatarProceduralStyleEditPlan | undefined): number {
  if (!plan) return 0;
  if (plan === true) return 3;
  return plan.count ?? plan.variants ?? plan.edits ?? plan.styles ?? 3;
}

function applyStyleEditDefaults(
  defaults: AvatarStyleEditRecipe | undefined,
  recipe: AvatarStyleEditRecipe
): AvatarStyleEditRecipe {
  if (!defaults) return recipe;
  const merged: AvatarStyleEditRecipe = { ...defaults, ...recipe };
  if (defaults.variables && recipe.variables) {
    const recipeEntries = variableEntries(recipe.variables);
    const recipeNames = new Set(recipeEntries.map((entry) => entry.name));
    const defaultEntries = variableEntries(defaults.variables).filter((entry) => !recipeNames.has(entry.name));
    merged.variables = [...defaultEntries, ...recipeEntries];
  }
  return merged;
}

function assertStyleEditContainerWithinBudget(
  container: StyleEditContainer | undefined,
  options: { allowNestedTiers?: boolean } = {}
): void {
  if (!container) return;

  const tiers = collectionTiersFrom(container);
  if (tiers?.length) {
    if (!options.allowNestedTiers) {
      assertCollectionTiersWithinBudget(tiers);
    }
    return;
  }

  assertStyleEditsWithinBudget(container.styleEdits);
  assertStyleEditsWithinBudget(container.edits);
  assertStyleEditRecipeWithinBudget(container.styleEditRecipe);
  assertStyleEditRecipeWithinBudget(container.editRecipe);
  container.styleEditRecipes?.forEach(assertStyleEditRecipeWithinBudget);
  container.editRecipes?.forEach(assertStyleEditRecipeWithinBudget);
  assertStyleEditSetWithinBudget(container.styleEditSet);
  assertStyleEditSetWithinBudget(container.editSet);
  assertProceduralStyleEditWithinBudget(container.proceduralStyleEdits);
  assertProceduralStyleEditWithinBudget(container.proceduralEdits);
  assertProceduralStyleEditWithinBudget(container.styleEditGenerator);
  assertProceduralStyleEditWithinBudget(container.editGenerator);
}

function assertStyleEditSetWithinBudget(set: AvatarStyleEditRecipeSet | undefined): void {
  if (!set) return;
  if (!Array.isArray(set.recipes) || set.recipes.length === 0) {
    throw new Error('Style edit sets must include one or more recipes.');
  }
  const defaults = set.defaults ?? set.editDefaults;
  set.recipes.forEach((recipe) => assertStyleEditRecipeWithinBudget(applyStyleEditDefaults(defaults, recipe)));
}

function assertStyleEditRecipeWithinBudget(recipe: AvatarStyleEditRecipe | undefined): void {
  if (!recipe) return;
  if (!hasPromptSource(recipe)) {
    throw new Error('Style edit recipes must include a prompt template.');
  }
  if (promptSourceLength(recipe) > configuredLimits.maxPromptChars) {
    throw new Error(`Style edit prompt templates must be under ${configuredLimits.maxPromptChars.toLocaleString()} characters.`);
  }
  const idTemplate = recipe.idTemplate ?? recipe.styleIdTemplate ?? recipe.id ?? recipe.styleId;
  if (idTemplate && idTemplate.length > 120) {
    throw new Error('Style edit id templates are too long.');
  }
  const variants = variantCount(recipe);
  if (!Number.isInteger(variants) || variants < 1) {
    throw new Error('Style edit recipe variants must be a positive integer.');
  }
  const strategy = matrixStrategy(recipe);
  if (strategy === 'invalid') {
    throw new Error('Style edit recipe matrix strategy must be cartesian or zip.');
  }
  const variables = variableEntries(variableSource(recipe));
  if (strategy === 'zip') {
    assertZipVariables(variables);
  }
  assertMatrixRows(includeRows(recipe), 'style edit include');
  assertMatrixRows(excludeRows(recipe), 'style edit exclude');
}

function assertProceduralStyleEditWithinBudget(plan: true | AvatarProceduralStyleEditPlan | undefined): void {
  if (!plan || plan === true) return;
  const count = proceduralStyleEditCount(plan);
  if (!Number.isInteger(count) || count < 1) {
    throw new Error('Procedural style edit count must be a positive integer.');
  }
}

function promptSourceLength(recipe: PromptRecipeLike): number {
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
  webhookUrl?: string;
  idempotencyKey?: string;
}

export interface ProgrammaticBatchCreateOptions extends BatchCreateOptions {}

export interface ProgrammaticBatchPreviewOptions {
  referenceImage?: string;
  sampleLimit?: number;
  warningSeverity?: 'all' | 'critical' | 'none';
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
    ...(options.webhookUrl ? { webhookUrl: options.webhookUrl } : {}),
  });

  const response = await fetch(`${apiBase()}/batches`, {
    method: 'POST',
    credentials: 'omit',
    headers,
    body,
  });

  if (!response.ok) {
    await raiseBatchApiError(response);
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
    ...(options.webhookUrl ? { webhookUrl: options.webhookUrl } : {}),
  });

  const response = await fetch(`${apiBase()}/batches`, {
    method: 'POST',
    credentials: 'omit',
    headers,
    body,
  });

  if (!response.ok) {
    await raiseBatchApiError(response);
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
    ...(options.warningSeverity ? { warningSeverity: options.warningSeverity } : {}),
  });

  const response = await fetch(`${apiBase()}/batches/preview`, {
    method: 'POST',
    credentials: 'omit',
    headers,
    body,
  });

  if (!response.ok) {
    await raiseBatchApiError(response);
  }

  return response.json();
}

/** Fetches server-configured batch orchestration limits. */
export async function fetchBatchLimits(): Promise<BatchLimitsResponse> {
  const response = await fetch(`${apiBase()}/batches/limits`, {
    method: 'GET',
    credentials: 'omit',
    headers: await authHeaders(),
  });

  if (!response.ok) {
    await raiseBatchApiError(response);
  }

  return response.json();
}

/** Aligns client-side validation caps with the backend limits endpoint. */
export async function syncBatchLimitsFromServer(): Promise<BatchLimitsResponse> {
  const limits = await fetchBatchLimits();
  configureBatchLimits({
    maxBatchJobs: limits.maxJobsPerBatch,
    maxCollectionTiers: limits.maxCollectionTiers,
    maxEditsPerTier: limits.maxEditsPerTier,
    maxPromptChars: limits.maxPromptChars,
  });
  return limits;
}

/** Fetches the JSON Schema describing batch API payloads. */
export async function fetchBatchApiSchema(): Promise<Record<string, unknown>> {
  const response = await fetch(`${apiBase()}/batches/schema`, {
    method: 'GET',
    credentials: 'omit',
    headers: await authHeaders(),
  });

  if (!response.ok) {
    await raiseBatchApiError(response);
  }

  return response.json();
}

/** Fetches the OpenAPI 3.1 document for batch endpoints. */
export async function fetchBatchOpenApi(): Promise<Record<string, unknown>> {
  const response = await fetch(`${apiBase()}/batches/openapi`, {
    method: 'GET',
    credentials: 'omit',
    headers: await authHeaders(),
  });

  if (!response.ok) {
    await raiseBatchApiError(response);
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
    await raiseBatchApiError(response);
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
    await raiseBatchApiError(response);
  }
}
