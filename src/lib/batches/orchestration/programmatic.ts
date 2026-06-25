/**
 * Programmatic generation: expands declarative recipes into concrete job specs.
 * Port of legacy Elixir batches/programmatic_generation.ex
 * (deterministic paths). The LLM-backed procedural prompt generator
 * (`AvatarBackend.PromptPlanner`) is intentionally NOT ported — procedural
 * recipes return an explicit `procedural_unsupported` error (documented in
 * MIGRATION.md). Everything deterministic is faithfully reproduced:
 *
 *   - prompt template composition (prefix/base/suffix, promptParts)
 *   - variable normalization + Cartesian / zip combination strategies
 *   - matrix include/exclude rows
 *   - {{variant}} / {{index}} placeholders + variants multiplier
 *   - template variable validation
 *   - style edits: static lists, recipe expansion, recipe sets
 *   - collection tiers (parent→child edit trees)
 *   - quota validation (jobs / tiers / edits-per-tier / prompt length)
 *
 * Output job specs are the same shape consumed by the orchestration engine
 * (`JobSpec`): a base job plus `styleEdits` that become tiered child jobs.
 */

const MAX_VARIABLE_NAME_CHARS = 64;
const DEFAULT_MAX_PROMPT_CHARS = 4000;
const DEFAULT_MAX_VARIABLES = 20;
const DEFAULT_MAX_VALUES_PER_VARIABLE = 100;
const DEFAULT_MAX_MATRIX_ROWS = 100;
const DEFAULT_MAX_COLLECTION_TIERS = 8;
const DEFAULT_MAX_EDITS_PER_TIER = 128;
const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

export interface ExpandOpts {
  maxJobs?: number;
  maxPromptChars?: number;
  maxVariables?: number;
  maxValuesPerVariable?: number;
  maxMatrixRows?: number;
  maxCollectionTiers?: number;
  maxEditsPerTier?: number;
}

export interface StyleEditSpec {
  id: string;
  prompt: string;
  model: string | null;
  tier?: number | null;
  parentStyleId?: string | null;
}

export interface ProgramJobSpec {
  prompt: string;
  model: string | null;
  referenceImage: string | null;
  styleEdits: StyleEditSpec[];
}

export type ExpandResult = { ok: true; specs: ProgramJobSpec[] } | { ok: false; error: string };

type Recipe = Record<string, unknown>;
type Combination = Record<string, string>;

// ---- generic map helpers (map_get / first_present) ----

function mapGet(map: Recipe, ...keys: string[]): unknown {
  for (const k of keys) {
    if (map != null && Object.prototype.hasOwnProperty.call(map, k)) return map[k];
  }
  return undefined;
}

function opt<T>(value: T | undefined, def: T): T {
  return value === undefined ? def : value;
}

// ---- public entry ----

export function expand(recipeOrRecipes: unknown, opts: ExpandOpts = {}): ExpandResult {
  if (Array.isArray(recipeOrRecipes)) {
    return expandRecipes(recipeOrRecipes as Recipe[], {}, opts);
  }
  if (recipeOrRecipes && typeof recipeOrRecipes === "object") {
    const set = recipeOrRecipes as Recipe;
    const recipes = mapGet(set, "recipes");
    if (recipes === undefined) {
      const one = expandOne(set, opts);
      if (!one.ok) return one;
      return limitTotal(one.specs, opts);
    }
    if (Array.isArray(recipes)) {
      const defaults = (mapGet(set, "defaults", "jobDefaults") as Recipe) ?? {};
      if (defaults && typeof defaults !== "object") return { ok: false, error: "invalid_generation_program" };
      return expandRecipes(recipes as Recipe[], defaults, opts);
    }
    return { ok: false, error: "invalid_generation_program" };
  }
  return { ok: false, error: "invalid_generation_program" };
}

function expandRecipes(recipes: Recipe[], defaults: Recipe, opts: ExpandOpts): ExpandResult {
  const all: ProgramJobSpec[] = [];
  for (const recipe of recipes) {
    const withDefaults = applyDefaults(recipe, defaults);
    if (!withDefaults.ok) return withDefaults;
    const one = expandOne(withDefaults.recipe, opts);
    if (!one.ok) return one;
    all.push(...one.specs);
  }
  return limitTotal(all, opts);
}

function applyDefaults(recipe: Recipe, defaults: Recipe): { ok: true; recipe: Recipe } | { ok: false; error: string } {
  if (!recipe || typeof recipe !== "object") return { ok: true, recipe };
  // Shallow merge (recipe wins). Variable merging in the Elixir version is by
  // name; for the supported shapes a shallow merge is equivalent.
  return { ok: true, recipe: { ...defaults, ...recipe } };
}

function expandOne(recipe: Recipe, opts: ExpandOpts): ExpandResult {
  if (!recipe || typeof recipe !== "object") return { ok: false, error: "invalid_generation_program" };

  if (isProcedural(recipe)) {
    // The LLM-backed procedural prompt generator is not ported.
    return { ok: false, error: "procedural_unsupported" };
  }

  const template = normalizeTemplate(recipe, opts);
  if (!template.ok) return template;

  const variables = normalizeVariables(variableSource(recipe));
  if (!variables.ok) return variables;

  const variants = normalizeVariants(variantCount(recipe));
  if (!variants.ok) return variants;

  const strategy = normalizeMatrixStrategy(recipe);
  if (!strategy.ok) return strategy;

  const includeRows = normalizeMatrixRows(matrixRows(recipe, "include"));
  if (!includeRows.ok) return includeRows;
  const excludeRows = normalizeMatrixRows(matrixRows(recipe, "exclude"));
  if (!excludeRows.ok) return excludeRows;

  const dimErr = validateDimensions(variables.pairs, opts);
  if (dimErr) return dimErr;
  const rowErr = validateMatrixRows(includeRows.rows, excludeRows.rows, opts);
  if (rowErr) return rowErr;
  const tplErr = validateTemplateVariables(template.value, variables.pairs, includeRows.rows, {});
  if (tplErr) return tplErr;

  const comboRes = variableCombinations(variables.pairs, strategy.value);
  if (!comboRes.ok) return comboRes;
  const combinations = applyMatrixRows(comboRes.combinations, includeRows.rows, excludeRows.rows);

  const countErr = validateExpandedCount(combinations, variants.value, opts);
  if (countErr) return countErr;

  return buildJobs(template.value, combinations, variants.value, recipe, opts);
}

function isProcedural(recipe: Recipe): boolean {
  return (
    truthy(mapGet(recipe, "procedural")) ||
    truthy(mapGet(recipe, "generatePrompts")) ||
    isObject(mapGet(recipe, "promptGenerator"))
  );
}

function truthy(v: unknown): boolean {
  return v === true || isObject(v);
}
function isObject(v: unknown): v is Recipe {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ---- template composition ----

function normalizeTemplate(recipe: Recipe, opts: ExpandOpts): { ok: true; value: string } | { ok: false; error: string } {
  const composed = composeTemplate(recipe);
  if (!composed.ok) return composed;
  const trimmed = composed.value.trim();
  const maxChars = opt(opts.maxPromptChars, DEFAULT_MAX_PROMPT_CHARS);
  if (trimmed === "") return { ok: false, error: "missing_prompt_template" };
  if (byteLength(trimmed) > maxChars) return { ok: false, error: "payload_too_large" };
  return { ok: true, value: trimmed };
}

function composeTemplate(recipe: Recipe): { ok: true; value: string } | { ok: false; error: string } {
  let base = mapGet(recipe, "promptTemplate", "template", "prompt", "basePrompt") as string | undefined;
  if (base == null) {
    const parts = mapGet(recipe, "promptParts");
    if (parts == null) return { ok: false, error: "missing_prompt_template" };
    const built = promptParts(parts, promptSeparator(recipe));
    if (!built.ok) return built;
    base = built.value;
  }
  if (typeof base !== "string") return { ok: false, error: "missing_prompt_template" };

  const prefix = optionalPart(recipe, "promptPrefix", "prefix");
  if (!prefix.ok) return prefix;
  const suffix = optionalPart(recipe, "promptSuffix", "suffix");
  if (!suffix.ok) return suffix;

  const value = [prefix.value, base, suffix.value]
    .filter((s) => s != null)
    .map((s) => (s as string).trim())
    .filter((s) => s !== "")
    .join(" ");
  return { ok: true, value };
}

function promptParts(parts: unknown, separator: string): { ok: true; value: string } | { ok: false; error: string } {
  if (!Array.isArray(parts)) return { ok: false, error: "invalid_prompt_parts" };
  const values: string[] = [];
  for (const part of parts) {
    if (typeof part === "string") values.push(part);
    else if (isObject(part) && typeof part.text === "string") values.push(part.text);
    else return { ok: false, error: "invalid_prompt_parts" };
  }
  const cleaned = values.map((v) => v.trim()).filter((v) => v !== "");
  if (cleaned.length === 0) return { ok: false, error: "missing_prompt_template" };
  return { ok: true, value: cleaned.join(separator) };
}

function promptSeparator(recipe: Recipe): string {
  const sep = mapGet(recipe, "promptSeparator", "separator");
  return typeof sep === "string" ? sep : ", ";
}

function optionalPart(recipe: Recipe, ...keys: string[]): { ok: true; value: string | null } | { ok: false; error: string } {
  const v = mapGet(recipe, ...keys);
  if (v == null) return { ok: true, value: null };
  if (typeof v === "string") return { ok: true, value: v };
  return { ok: false, error: "invalid_prompt_parts" };
}

// ---- variables ----

type VarPair = [string, string[]];

function variableSource(recipe: Recipe): unknown {
  const vars = mapGet(recipe, "variables");
  if (vars != null) return vars;
  return matrixVariables(recipe);
}

function matrixVariables(recipe: Recipe): unknown {
  const matrix = mapGet(recipe, "matrix");
  if (isObject(matrix)) {
    const out: Recipe = { ...matrix };
    delete out.include;
    delete out.exclude;
    delete out.strategy;
    return out;
  }
  return undefined;
}

function normalizeVariables(variables: unknown): { ok: true; pairs: VarPair[] } | { ok: false; error: string } {
  if (variables == null) return { ok: true, pairs: [] };

  const pairs: VarPair[] = [];
  if (isObject(variables)) {
    for (const [name, rawValues] of Object.entries(variables)) {
      const nm = normalizeVariableName(name);
      if (!nm.ok) return nm;
      const vals = normalizeVariableValues(rawValues);
      if (!vals.ok) return vals;
      pairs.push([nm.value, vals.values]);
    }
    pairs.sort((a, b) => a[0].localeCompare(b[0]));
    return { ok: true, pairs };
  }
  if (Array.isArray(variables)) {
    for (const entry of variables) {
      if (!isObject(entry)) return { ok: false, error: "invalid_variables" };
      const name = mapGet(entry, "name");
      const values = mapGet(entry, "values");
      if (name == null || values == null) return { ok: false, error: "invalid_variables" };
      const nm = normalizeVariableName(name as string);
      if (!nm.ok) return nm;
      const vals = normalizeVariableValues(values);
      if (!vals.ok) return vals;
      pairs.push([nm.value, vals.values]);
    }
    return { ok: true, pairs };
  }
  return { ok: false, error: "invalid_variables" };
}

function normalizeVariableName(name: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof name !== "string") return { ok: false, error: "invalid_variables" };
  const trimmed = name.trim();
  if (trimmed === "" || byteLength(trimmed) > MAX_VARIABLE_NAME_CHARS) return { ok: false, error: "invalid_variables" };
  if (!/^[a-zA-Z0-9_.-]+$/.test(trimmed)) return { ok: false, error: "invalid_variables" };
  return { ok: true, value: trimmed };
}

function normalizeVariableValues(values: unknown): { ok: true; values: string[] } | { ok: false; error: string } {
  const list = Array.isArray(values) ? values : [values];
  const out: string[] = [];
  for (const v of list) {
    const nv = normalizeVariableValue(v);
    if (!nv.ok) return nv;
    out.push(nv.value);
  }
  if (out.length === 0) return { ok: false, error: "invalid_variables" };
  return { ok: true, values: out };
}

function normalizeVariableValue(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return { ok: false, error: "invalid_variables" };
    return { ok: true, value: trimmed };
  }
  if (typeof value === "number" && Number.isFinite(value)) return { ok: true, value: String(value) };
  if (typeof value === "boolean") return { ok: true, value: String(value) };
  return { ok: false, error: "invalid_variables" };
}

function variantCount(recipe: Recipe): unknown {
  return mapGet(recipe, "variants", "repeat", "repeats", "count");
}

function normalizeVariants(value: unknown): { ok: true; value: number } | { ok: false; error: string } {
  if (value == null) return { ok: true, value: 1 };
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return { ok: true, value };
  if (typeof value === "string") {
    const n = Number(value.trim());
    if (Number.isInteger(n) && n > 0) return { ok: true, value: n };
  }
  return { ok: false, error: "invalid_variant_count" };
}

// ---- matrix strategy + rows ----

function normalizeMatrixStrategy(recipe: Recipe): { ok: true; value: "cartesian" | "zip" } | { ok: false; error: string } {
  const matrix = mapGet(recipe, "matrix");
  const raw =
    mapGet(recipe, "matrixStrategy", "strategy", "expansion") ??
    (isObject(matrix) ? mapGet(matrix, "strategy") : undefined);
  if (raw == null) return { ok: true, value: "cartesian" };
  if (raw === "cartesian" || raw === "matrix") return { ok: true, value: "cartesian" };
  if (raw === "zip" || raw === "paired") return { ok: true, value: "zip" };
  return { ok: false, error: "invalid_matrix_strategy" };
}

function matrixRows(recipe: Recipe, key: "include" | "exclude"): unknown {
  const direct = mapGet(recipe, key);
  if (direct != null) return direct;
  const matrix = mapGet(recipe, "matrix");
  if (isObject(matrix)) return mapGet(matrix, key);
  return undefined;
}

function normalizeMatrixRows(rows: unknown): { ok: true; rows: Combination[] } | { ok: false; error: string } {
  if (rows == null) return { ok: true, rows: [] };
  if (!Array.isArray(rows)) return { ok: false, error: "invalid_matrix_rows" };
  const out: Combination[] = [];
  for (const row of rows) {
    if (!isObject(row)) return { ok: false, error: "invalid_matrix_rows" };
    const norm: Combination = {};
    const entries = Object.entries(row);
    if (entries.length === 0) return { ok: false, error: "invalid_matrix_rows" };
    for (const [name, value] of entries) {
      const nm = normalizeVariableName(name);
      const nv = normalizeVariableValue(value);
      if (!nm.ok || !nv.ok) return { ok: false, error: "invalid_matrix_rows" };
      norm[nm.value] = nv.value;
    }
    out.push(norm);
  }
  return { ok: true, rows: out };
}

// ---- validation ----

type ValidationError = { ok: false; error: string } | null;

function validateDimensions(variables: VarPair[], opts: ExpandOpts): ValidationError {
  const maxVars = opt(opts.maxVariables, DEFAULT_MAX_VARIABLES);
  const maxValues = opt(opts.maxValuesPerVariable, DEFAULT_MAX_VALUES_PER_VARIABLE);
  const maxChars = opt(opts.maxPromptChars, DEFAULT_MAX_PROMPT_CHARS);
  const names = variables.map(([n]) => n);
  if (variables.length > maxVars) return { ok: false, error: "too_many_variables" };
  if (names.length !== new Set(names).size) return { ok: false, error: "invalid_variables" };
  if (variables.some(([, vals]) => vals.length > maxValues)) return { ok: false, error: "too_many_variable_values" };
  if (variables.some(([, vals]) => vals.some((v) => byteLength(v) > maxChars)))
    return { ok: false, error: "payload_too_large" };
  return null;
}

function validateMatrixRows(includeRows: Combination[], excludeRows: Combination[], opts: ExpandOpts): ValidationError {
  const maxRows = opt(opts.maxMatrixRows, DEFAULT_MAX_MATRIX_ROWS);
  const maxVars = opt(opts.maxVariables, DEFAULT_MAX_VARIABLES);
  const maxChars = opt(opts.maxPromptChars, DEFAULT_MAX_PROMPT_CHARS);
  if (includeRows.length > maxRows || excludeRows.length > maxRows) return { ok: false, error: "too_many_matrix_rows" };
  const rows = [...includeRows, ...excludeRows];
  if (rows.some((r) => Object.keys(r).length > maxVars)) return { ok: false, error: "too_many_variables" };
  if (rows.some((r) => Object.values(r).some((v) => byteLength(v) > maxChars)))
    return { ok: false, error: "payload_too_large" };
  return null;
}

function validateTemplateVariables(
  template: string,
  variables: VarPair[],
  includeRows: Combination[],
  context: Combination,
): ValidationError {
  const allowed = new Set<string>([
    ...variables.map(([n]) => n),
    ...includeRows.flatMap((r) => Object.keys(r)),
    "variant",
    "index",
    "styleVariant",
    "styleIndex",
    "sourceIndex",
    ...Object.keys(context),
  ]);
  const unresolved = [...template.matchAll(PLACEHOLDER)].map((m) => m[1]).filter((n) => !allowed.has(n));
  return unresolved.length === 0 ? null : { ok: false, error: "unresolved_template_variables" };
}

function validateExpandedCount(combinations: Combination[], variants: number, opts: ExpandOpts): ValidationError {
  const count = combinations.length * variants;
  const maxJobs = opt(opts.maxJobs, 100);
  if (count === 0) return { ok: false, error: "empty_batch" };
  if (count > maxJobs) return { ok: false, error: "too_many_jobs" };
  return null;
}

function limitTotal(specs: ProgramJobSpec[], opts: ExpandOpts): ExpandResult {
  const total = specs.reduce((acc, s) => acc + 1 + s.styleEdits.length, 0);
  if (specs.length === 0) return { ok: false, error: "empty_batch" };
  if (total > opt(opts.maxJobs, 100)) return { ok: false, error: "too_many_jobs" };
  return { ok: true, specs };
}

// ---- combinations ----

function variableCombinations(
  variables: VarPair[],
  strategy: "cartesian" | "zip",
): { ok: true; combinations: Combination[] } | { ok: false; error: string } {
  if (variables.length === 0) return { ok: true, combinations: [{}] };
  if (strategy === "cartesian") return { ok: true, combinations: cartesian(variables) };
  // zip
  const counts = variables.map(([, v]) => v.length);
  if (new Set(counts).size !== 1) return { ok: false, error: "invalid_zip_variables" };
  const count = counts[0];
  const combinations: Combination[] = [];
  for (let i = 0; i < count; i++) {
    const combo: Combination = {};
    for (const [name, values] of variables) combo[name] = values[i];
    combinations.push(combo);
  }
  return { ok: true, combinations };
}

function cartesian(variables: VarPair[]): Combination[] {
  if (variables.length === 0) return [{}];
  const [[name, values], ...rest] = variables;
  const restCombos = cartesian(rest);
  const out: Combination[] = [];
  for (const value of values) {
    for (const combo of restCombos) out.push({ ...combo, [name]: value });
  }
  return out;
}

function applyMatrixRows(combinations: Combination[], includeRows: Combination[], excludeRows: Combination[]): Combination[] {
  let filtered = combinations.filter((c) => !excludeRows.some((row) => rowMatches(row, c)));
  if (filtered.length === 1 && Object.keys(filtered[0]).length === 0 && includeRows.length > 0) {
    filtered = [];
  }
  return [...filtered, ...includeRows];
}

function rowMatches(row: Combination, combination: Combination): boolean {
  return Object.entries(row).every(([k, v]) => combination[k] === v);
}

// ---- job building ----

function buildJobs(
  template: string,
  combinations: Combination[],
  variants: number,
  recipe: Recipe,
  opts: ExpandOpts,
): ExpandResult {
  const model = (mapGet(recipe, "model") as string | undefined) ?? null;
  const referenceImage = (mapGet(recipe, "referenceImage") as string | undefined) ?? null;
  if (referenceImage?.startsWith("data:")) {
    return { ok: false, error: "inline_reference_image_not_supported" };
  }
  const maxChars = opt(opts.maxPromptChars, DEFAULT_MAX_PROMPT_CHARS);

  const pairs: Array<{ combination: Combination; variant: number }> = [];
  for (const combination of combinations) {
    for (let variant = 1; variant <= variants; variant++) pairs.push({ combination, variant });
  }

  const specs: ProgramJobSpec[] = [];
  let index = 0;
  for (const { combination, variant } of pairs) {
    index++;
    const generated: Combination = { ...combination, variant: String(variant), index: String(index) };
    const prompt = renderTemplate(template, generated);
    if (PLACEHOLDER.test(prompt)) {
      PLACEHOLDER.lastIndex = 0;
      return { ok: false, error: "unresolved_template_variables" };
    }
    PLACEHOLDER.lastIndex = 0;
    if (byteLength(prompt) > maxChars) return { ok: false, error: "payload_too_large" };

    const context: Combination = { ...generated, basePrompt: prompt, prompt };
    const edits = expandStyleEdits(recipe, context, opts);
    if (!edits.ok) return edits;
    specs.push({ prompt, model, referenceImage, styleEdits: edits.edits });
  }
  return { ok: true, specs };
}

function renderTemplate(template: string, values: Combination): string {
  return template.replace(PLACEHOLDER, (_m, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name) ? values[name] : `{{${name}}}`,
  );
}

// ---- style edits ----

function expandStyleEdits(recipe: Recipe, context: Combination, opts: ExpandOpts): { ok: true; edits: StyleEditSpec[] } | { ok: false; error: string } {
  const tiers = collectionTiers(recipe);
  const hasTopLevel = topLevelStyleExpansion(recipe);

  if (Array.isArray(tiers) && hasTopLevel) return { ok: false, error: "invalid_collection_tiers" };

  if (Array.isArray(tiers)) {
    return expandCollectionTiers(recipe, tiers, context, opts);
  }
  return expandFlatStyleEdits(recipe, context, opts);
}

function collectionTiers(recipe: Recipe): unknown {
  return mapGet(recipe, "collectionTiers", "styleEditTiers", "editTiers");
}

function topLevelStyleExpansion(recipe: Recipe): boolean {
  return styleEditSources(recipe).length > 0;
}

type StyleSource =
  | { kind: "static"; edits: unknown }
  | { kind: "recipe"; recipe: unknown }
  | { kind: "set"; set: Recipe };

function styleEditSources(recipe: Recipe): StyleSource[] {
  const sources: StyleSource[] = [];
  // direct static
  for (const key of ["styleEdits", "edits"] as const) {
    const v = mapGet(recipe, key);
    if (v != null) sources.push({ kind: "static", edits: v });
  }
  // single recipe
  const single = mapGet(recipe, "styleEditRecipe", "editRecipe");
  if (single != null) sources.push({ kind: "recipe", recipe: single });
  // recipe lists
  const list = mapGet(recipe, "styleEditRecipes", "editRecipes");
  if (Array.isArray(list)) for (const r of list) sources.push({ kind: "recipe", recipe: r });
  // sets
  const set = mapGet(recipe, "styleEditSet", "editSet");
  if (isObject(set)) sources.push({ kind: "set", set });
  return sources;
}

function expandFlatStyleEdits(recipe: Recipe, context: Combination, opts: ExpandOpts): { ok: true; edits: StyleEditSpec[] } | { ok: false; error: string } {
  const sources = styleEditSources(recipe);
  const all: StyleEditSpec[] = [];
  let sourceIndex = 0;
  for (const source of sources) {
    sourceIndex++;
    const res = expandStyleEditSource(source, sourceIndex, context, opts);
    if (!res.ok) return res;
    all.push(...res.edits.map((e) => ({ ...e, tier: null, parentStyleId: null })));
  }
  return validateStyleEditIds(all);
}

function expandStyleEditSource(source: StyleSource, sourceIndex: number, context: Combination, opts: ExpandOpts): { ok: true; edits: StyleEditSpec[] } | { ok: false; error: string } {
  if (source.kind === "static") return expandStaticStyleEdits(source.edits, context, opts);
  if (source.kind === "recipe") return expandStyleEditRecipe(source.recipe, {}, sourceIndex, context, opts);
  return expandStyleEditSet(source.set, sourceIndex, context, opts);
}

function expandStaticStyleEdits(edits: unknown, context: Combination, opts: ExpandOpts): { ok: true; edits: StyleEditSpec[] } | { ok: false; error: string } {
  if (!Array.isArray(edits)) return { ok: false, error: "invalid_style_edits" };
  const out: StyleEditSpec[] = [];
  let index = 0;
  for (const edit of edits) {
    index++;
    if (!isObject(edit)) return { ok: false, error: "invalid_style_edits" };
    const values: Combination = { ...context, styleIndex: String(index) };
    const id = mapGet(edit, "id");
    const model = (mapGet(edit, "model") as string | undefined) ?? null;
    const idRes = renderStyleEditId(typeof id === "string" ? id : `style_${index}`, values);
    if (!idRes.ok) return idRes;
    const tpl = normalizeTemplate(edit, opts);
    if (!tpl.ok) return tpl.error === "missing_prompt_template" ? { ok: false, error: "invalid_style_edits" } : tpl;
    const tplErr = validateTemplateVariables(tpl.value, [], [], values);
    if (tplErr) return tplErr;
    const promptRes = renderStyleEditPrompt(tpl.value, values, opts);
    if (!promptRes.ok) return promptRes;
    out.push({ id: idRes.value, prompt: promptRes.value, model });
  }
  return { ok: true, edits: out };
}

function expandStyleEditSet(set: Recipe, sourceIndex: number, context: Combination, opts: ExpandOpts): { ok: true; edits: StyleEditSpec[] } | { ok: false; error: string } {
  const defaults = (mapGet(set, "defaults", "editDefaults") as Recipe) ?? {};
  const recipes = mapGet(set, "recipes");
  if (!isObject(defaults)) return { ok: false, error: "invalid_generation_program" };
  if (!Array.isArray(recipes)) return { ok: false, error: "invalid_generation_program" };
  const all: StyleEditSpec[] = [];
  let i = 0;
  for (const r of recipes) {
    i++;
    const res = expandStyleEditRecipe(r, defaults, sourceIndex + i - 1, context, opts);
    if (!res.ok) return res;
    all.push(...res.edits);
  }
  return { ok: true, edits: all };
}

function expandStyleEditRecipe(recipe: unknown, defaults: Recipe, sourceIndex: number, context: Combination, opts: ExpandOpts): { ok: true; edits: StyleEditSpec[] } | { ok: false; error: string } {
  if (!isObject(recipe)) return { ok: false, error: "invalid_generation_program" };
  const merged = { ...defaults, ...recipe };

  const tpl = normalizeTemplate(merged, opts);
  if (!tpl.ok) return tpl.error === "missing_prompt_template" ? { ok: false, error: "invalid_style_edits" } : tpl;
  const idTemplate = normalizeStyleEditIdTemplate(merged, sourceIndex);
  if (!idTemplate.ok) return idTemplate;
  const variables = normalizeVariables(variableSource(merged));
  if (!variables.ok) return variables;
  const variants = normalizeVariants(variantCount(merged));
  if (!variants.ok) return variants;
  const strategy = normalizeMatrixStrategy(merged);
  if (!strategy.ok) return strategy;
  const includeRows = normalizeMatrixRows(matrixRows(merged, "include"));
  if (!includeRows.ok) return includeRows;
  const excludeRows = normalizeMatrixRows(matrixRows(merged, "exclude"));
  if (!excludeRows.ok) return excludeRows;
  const dimErr = validateDimensions(variables.pairs, opts);
  if (dimErr) return dimErr;
  const rowErr = validateMatrixRows(includeRows.rows, excludeRows.rows, opts);
  if (rowErr) return rowErr;
  const tplErr = validateTemplateVariables(tpl.value, variables.pairs, includeRows.rows, context);
  if (tplErr) return tplErr;
  const idErr = validateTemplateVariables(idTemplate.value, variables.pairs, includeRows.rows, context);
  if (idErr) return idErr;
  const comboRes = variableCombinations(variables.pairs, strategy.value);
  if (!comboRes.ok) return comboRes;
  const combinations = applyMatrixRows(comboRes.combinations, includeRows.rows, excludeRows.rows);
  const countErr = validateExpandedCount(combinations, variants.value, opts);
  if (countErr) return countErr;

  const model = (mapGet(merged, "model") as string | undefined) ?? null;
  const out: StyleEditSpec[] = [];
  const pairs: Array<{ combination: Combination; variant: number }> = [];
  for (const combination of combinations) {
    for (let variant = 1; variant <= variants.value; variant++) pairs.push({ combination, variant });
  }
  let index = 0;
  for (const { combination, variant } of pairs) {
    index++;
    const values: Combination = {
      ...context,
      ...combination,
      sourceIndex: String(sourceIndex),
      styleVariant: String(variant),
      styleIndex: String(index),
    };
    const idRes = renderStyleEditId(idTemplate.value, values);
    if (!idRes.ok) return idRes;
    const promptRes = renderStyleEditPrompt(tpl.value, values, opts);
    if (!promptRes.ok) return promptRes;
    out.push({ id: idRes.value, prompt: promptRes.value, model });
  }
  return { ok: true, edits: out };
}

function normalizeStyleEditIdTemplate(recipe: Recipe, sourceIndex: number): { ok: true; value: string } | { ok: false; error: string } {
  const template =
    (mapGet(recipe, "idTemplate", "styleIdTemplate", "id", "styleId") as string | undefined) ??
    `style_${sourceIndex}_{{styleIndex}}`;
  if (typeof template === "string" && template.trim() !== "") return { ok: true, value: template.trim() };
  return { ok: false, error: "invalid_style_edits" };
}

function renderStyleEditId(id: string, values: Combination): { ok: true; value: string } | { ok: false; error: string } {
  const rendered = renderTemplate(id.trim(), values);
  if (PLACEHOLDER.test(rendered)) {
    PLACEHOLDER.lastIndex = 0;
    return { ok: false, error: "unresolved_template_variables" };
  }
  PLACEHOLDER.lastIndex = 0;
  if (/^[a-zA-Z0-9_.-]{1,80}$/.test(rendered)) return { ok: true, value: rendered };
  return { ok: false, error: "invalid_style_edits" };
}

function renderStyleEditPrompt(template: string, values: Combination, opts: ExpandOpts): { ok: true; value: string } | { ok: false; error: string } {
  const prompt = renderTemplate(template, values);
  const maxChars = opt(opts.maxPromptChars, DEFAULT_MAX_PROMPT_CHARS);
  if (PLACEHOLDER.test(prompt)) {
    PLACEHOLDER.lastIndex = 0;
    return { ok: false, error: "unresolved_template_variables" };
  }
  PLACEHOLDER.lastIndex = 0;
  if (byteLength(prompt) > maxChars) return { ok: false, error: "payload_too_large" };
  if (prompt.trim() === "") return { ok: false, error: "invalid_style_edits" };
  return { ok: true, value: prompt };
}

// ---- collection tiers ----

interface TierPlan {
  tier: number;
  parentTier: number | null;
  recipe: Recipe;
}

function expandCollectionTiers(recipe: Recipe, tiers: unknown[], baseContext: Combination, opts: ExpandOpts): { ok: true; edits: StyleEditSpec[] } | { ok: false; error: string } {
  const plansRes = normalizeCollectionTiers(tiers, opts);
  if (!plansRes.ok) return plansRes;
  const plans = plansRes.plans;

  const tierMap = new Map<number, StyleEditSpec[]>();
  const allEdits: StyleEditSpec[] = [];

  for (const plan of plans) {
    const parentEdits = tierParentEdits(plan, tierMap, baseContext);
    if (plan.parentTier != null && parentEdits.length === 0) return { ok: false, error: "invalid_collection_tiers" };

    const tierEdits: StyleEditSpec[] = [];
    for (const parent of parentEdits) {
      const tierContext: Combination = {
        ...baseContext,
        parentStyleId: parent.id ?? "",
        parentPrompt: parent.prompt ?? "",
        tier: String(plan.tier),
        depth: String(plan.tier),
      };
      const sources = styleEditSources(plan.recipe);
      if (sources.length === 0) return { ok: false, error: "invalid_collection_tiers" };
      let sourceIndex = 0;
      for (const source of sources) {
        sourceIndex++;
        const res = expandStyleEditSource(source, sourceIndex, tierContext, opts);
        if (!res.ok) return res;
        for (const edit of res.edits) {
          tierEdits.push({
            ...edit,
            id: disambiguateId(maybePrefixTierId(edit.id, plan.tier), parent.id, plan.tier),
            tier: plan.tier,
            parentStyleId: parent.id,
          });
        }
      }
    }
    tierMap.set(plan.tier, tierEdits);
    allEdits.push(...tierEdits);
  }

  const volErr = validateTierEditVolume(allEdits, opts);
  if (volErr) return volErr;
  return validateStyleEditIds(allEdits);
}

function tierParentEdits(plan: TierPlan, tierMap: Map<number, StyleEditSpec[]>, baseContext: Combination): Array<{ id: string | null; prompt: string }> {
  if (plan.tier === 1 && plan.parentTier == null) {
    return [{ id: null, prompt: (baseContext.basePrompt ?? baseContext.prompt) as string }];
  }
  return (tierMap.get(plan.parentTier as number) ?? []).map((e) => ({ id: e.id, prompt: e.prompt }));
}

function normalizeCollectionTiers(tiers: unknown[], opts: ExpandOpts): { ok: true; plans: TierPlan[] } | { ok: false; error: string } {
  const plans: TierPlan[] = [];
  for (const tier of tiers) {
    if (!isObject(tier)) return { ok: false, error: "invalid_collection_tiers" };
    const tierNumRaw = mapGet(tier, "tier", "depth");
    const parentRaw = mapGet(tier, "parentTier", "parent");
    const tierNum = normalizeTierNumber(tierNumRaw);
    if (tierNum == null) return { ok: false, error: "invalid_collection_tiers" };
    const parentTier = parentRaw == null ? null : normalizeTierNumber(parentRaw);
    if (parentRaw != null && parentTier == null) return { ok: false, error: "invalid_collection_tiers" };
    if (tierNum === 1 && parentTier != null) return { ok: false, error: "invalid_collection_tiers" };
    if (tierNum > 1 && (parentTier == null || parentTier >= tierNum)) return { ok: false, error: "invalid_collection_tiers" };
    plans.push({ tier: tierNum, parentTier, recipe: tier });
  }
  plans.sort((a, b) => a.tier - b.tier);
  return validateTierChain(plans, opts);
}

function normalizeTierNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  if (typeof value === "string") {
    const n = Number(value.trim());
    if (Number.isInteger(n) && n > 0) return n;
  }
  return null;
}

function validateTierChain(plans: TierPlan[], opts: ExpandOpts): { ok: true; plans: TierPlan[] } | { ok: false; error: string } {
  if (plans.length === 0) return { ok: true, plans };
  const tiers = plans.map((p) => p.tier);
  if (tiers.length !== new Set(tiers).size) return { ok: false, error: "invalid_collection_tiers" };
  if (plans[0].tier !== 1) return { ok: false, error: "invalid_collection_tiers" };
  const sorted = [...tiers].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) if (sorted[i] !== i + 1) return { ok: false, error: "invalid_collection_tiers" };
  if (plans.some((p) => p.tier > 1 && !tiers.includes(p.parentTier as number))) return { ok: false, error: "invalid_collection_tiers" };
  const maxAllowed = opt(opts.maxCollectionTiers, DEFAULT_MAX_COLLECTION_TIERS);
  const maxTier = Math.max(...tiers);
  if (plans.length > maxAllowed || maxTier > maxAllowed) return { ok: false, error: "invalid_collection_tiers" };
  return { ok: true, plans };
}

function validateTierEditVolume(edits: StyleEditSpec[], opts: ExpandOpts): ValidationError {
  const maxEdits = opt(opts.maxEditsPerTier, DEFAULT_MAX_EDITS_PER_TIER);
  const byTier = new Map<number, number>();
  for (const e of edits) {
    const t = e.tier ?? 1;
    byTier.set(t, (byTier.get(t) ?? 0) + 1);
  }
  for (const count of byTier.values()) if (count > maxEdits) return { ok: false, error: "invalid_collection_tiers" };
  return null;
}

function maybePrefixTierId(id: string, tier: number): string {
  const prefix = `t${tier}_`;
  const marker = `_t${tier}_`;
  if (id.startsWith(prefix) || id.includes(marker)) return id;
  if (byteLength(prefix + id) > 80) return id;
  return prefix + id;
}

function disambiguateId(id: string, parentStyleId: string | null, tier: number): string {
  if (!parentStyleId || parentStyleId === "" || tier <= 1) return id;
  const suffix = `__${parentStyleId}`;
  if (id.includes(parentStyleId) || id.endsWith(suffix)) return id;
  if (byteLength(id + suffix) > 80) {
    const trim = 80 - byteLength(suffix);
    return id.slice(0, trim) + suffix;
  }
  return id + suffix;
}

// ---- style-edit graph validation ----

function validateStyleEditIds(edits: StyleEditSpec[]): { ok: true; edits: StyleEditSpec[] } | { ok: false; error: string } {
  const ids = edits.map((e) => e.id);
  if (ids.length !== new Set(ids).size) return { ok: false, error: "invalid_style_edits" };

  // acyclic check
  const idToParent = new Map<string, string | null>(edits.map((e) => [e.id, e.parentStyleId ?? null]));
  for (const e of edits) {
    const visited = new Set<string>([e.id]);
    let cur: string | null = e.id;
    while (cur != null) {
      const parent: string | null = idToParent.get(cur) ?? null;
      if (parent == null) break;
      if (visited.has(parent)) return { ok: false, error: "invalid_style_edits" };
      visited.add(parent);
      cur = parent;
    }
  }

  // parent refs valid
  const idSet = new Set(ids);
  for (const e of edits) {
    const p = e.parentStyleId;
    if (p != null && (p === e.id || !idSet.has(p))) return { ok: false, error: "invalid_style_edits" };
  }
  return { ok: true, edits };
}

// ---- util ----

function byteLength(s: string): number {
  return Buffer.byteLength(s, "utf8");
}
