/**
 * DreamBees Admin Generation API client (see ADMIN_GENERATION_API.md).
 *
 * @internal Import only from avatar-generation-gateway.ts or script-gateway.ts.
 */

import fs from "node:fs";
import path from "node:path";

export type GenResult = { ok: true; imageUrl: string } | { ok: false; error: string };

export const DEFAULT_ADMIN_PORTRAIT_MODELS = [
  "wai-illustrious",
  "nova-3d-cg-xl",
  "z-image-turbo-a100",
  "flux-2-klein-9b",
  "rin-anime-blend",
  "nova-furry-xl",
  "fwaun",
  "rin-anime-popcute",
  "scyrax-pastel",
  "kiwimix",
  "ani-detox",
  "crystal-cuteness",
  "veretoon-v10",
] as const;

export const ADMIN_FAST_FALLBACK_MODEL = "z-image-turbo-a100";

/** Style families — interleaved so consecutive picks avoid similar backends. */
const MODEL_STYLE_FAMILIES: readonly (readonly string[])[] = [
  ["wai-illustrious", "nova-3d-cg-xl"],
  ["z-image-turbo-a100"],
  ["flux-2-klein-9b", "fwaun", "kiwimix"],
  ["rin-anime-blend", "rin-anime-popcute"],
  ["ani-detox", "veretoon-v10"],
  ["crystal-cuteness", "scyrax-pastel"],
  ["nova-furry-xl"],
];

const FLOW_PARAMS = [
  { steps: 24, cfg: 3.5, scheduler: "FlowMatchEuler" },
  { steps: 28, cfg: 4.0, scheduler: "FlowMatchEuler" },
  { steps: 30, cfg: 4.25, scheduler: "FlowMatchEuler" },
  { steps: 32, cfg: 4.5, scheduler: "FlowMatchEuler" },
  { steps: 36, cfg: 5.0, scheduler: "FlowMatchEuler" },
  { steps: 40, cfg: 5.5, scheduler: "FlowMatchEuler" },
] as const;

const KLEIN_PARAMS = [
  { steps: 20, cfg: 3.0, scheduler: "FlowMatchEuler" },
  { steps: 25, cfg: 3.5, scheduler: "FlowMatchEuler" },
  { steps: 28, cfg: 4.0, scheduler: "FlowMatchEuler" },
  { steps: 30, cfg: 4.25, scheduler: "FlowMatchEuler" },
] as const;

const SDXL_PARAMS = [
  { steps: 24, cfg: 6.0, scheduler: "Euler a" },
  { steps: 28, cfg: 7.0, scheduler: "DPM++ 2M Karras" },
  { steps: 30, cfg: 6.5, scheduler: "Euler a" },
  { steps: 32, cfg: 7.5, scheduler: "DPM++ 2M Karras" },
  { steps: 34, cfg: 8.0, scheduler: "DPM++ 2M Karras" },
  { steps: 36, cfg: 7.0, scheduler: "DPM++ SDE Karras" },
] as const;

const TURBO_PARAMS = [
  { steps: 3, cfg: 1.2, scheduler: "FlowMatchEuler" },
  { steps: 4, cfg: 1.5, scheduler: "FlowMatchEuler" },
  { steps: 5, cfg: 1.8, scheduler: "FlowMatchEuler" },
  { steps: 6, cfg: 2.0, scheduler: "FlowMatchEuler" },
  { steps: 7, cfg: 2.3, scheduler: "FlowMatchEuler" },
  { steps: 8, cfg: 2.5, scheduler: "FlowMatchEuler" },
  { steps: 9, cfg: 3.0, scheduler: "FlowMatchEuler" },
] as const;

const PREMIUM_PARAMS = [
  { steps: 26, cfg: 6.5, scheduler: "Euler a" },
  { steps: 28, cfg: 7.0, scheduler: "DPM++ 2M Karras" },
  { steps: 30, cfg: 6.5, scheduler: "Euler a" },
  { steps: 32, cfg: 7.5, scheduler: "DPM++ 2M Karras" },
  { steps: 34, cfg: 8.0, scheduler: "DPM++ 2M Karras" },
  { steps: 36, cfg: 7.5, scheduler: "DPM++ SDE Karras" },
] as const;

const MODEL_PARAM_ROTATIONS: Record<string, readonly { steps: number; cfg: number; scheduler: string }[]> = {
  "z-image-turbo-a100": TURBO_PARAMS,
  "flux-2-klein-9b": KLEIN_PARAMS,
  klein: KLEIN_PARAMS,
  anima: FLOW_PARAMS,
  fwaun: FLOW_PARAMS,
  kiwimix: FLOW_PARAMS,
  "wai-illustrious": PREMIUM_PARAMS,
  "nova-3d-cg-xl": PREMIUM_PARAMS,
  "nova-furry-xl": SDXL_PARAMS,
  "scyrax-pastel": SDXL_PARAMS,
  "ani-detox": SDXL_PARAMS,
  "rin-anime-blend": SDXL_PARAMS,
  "rin-anime-popcute": SDXL_PARAMS,
  "crystal-cuteness": SDXL_PARAMS,
  "veretoon-v10": SDXL_PARAMS,
};

const PROMPT_SUFFIX_POOLS: Record<string, readonly string[]> = {
  premium: [
    "masterpiece, best quality, intricate details, cinematic lighting",
    "ultra detailed, sharp focus, rich colors, professional illustration",
    "highly detailed, dramatic lighting, polished anime art",
    "8k detail, vivid palette, clean linework, gallery quality",
  ],
  klein: [
    "expressive anime portrait, vibrant colors, soft lighting",
    "cinematic anime character portrait, clean composition, crisp focus",
    "modern anime style, vivid palette, detailed hair and features",
    "high quality anime illustration, studio lighting, smooth gradients",
  ],
  anima: [
    "anime illustration, vivid colors, clean lineart",
    "soft cel shading, expressive eyes, vibrant palette",
    "modern anime style, crisp outlines, dynamic pose",
    "illustration board quality, saturated tones, detailed hair",
  ],
  turbo: [
    "anime portrait, bold colors, sharp focus",
    "stylized character art, clean composition",
    "expressive anime face, high contrast lighting",
  ],
  rin: [
    "anime character portrait, detailed eyes, soft shading",
    "cute anime style, pastel highlights, clean skin",
    "pop anime aesthetic, glossy highlights, charming expression",
  ],
  sdxl: [
    "detailed character portrait, balanced lighting",
    "high quality illustration, refined shading",
    "polished character art, atmospheric depth",
    "studio quality portrait, nuanced colors",
  ],
  furry: [
    "anthro character portrait, detailed fur texture",
    "furry art style, expressive features, rich fur rendering",
  ],
  cgi: [
    "3d render quality, volumetric lighting, cg illustration",
    "semi-realistic cg portrait, detailed materials, studio lighting",
  ],
};

const NEGATIVE_PROMPT_POOL = [
  "low quality, worst quality, blurry, bad anatomy, watermark, text, logo",
  "lowres, jpeg artifacts, extra fingers, deformed, ugly, duplicate",
  "bad hands, missing limbs, cropped, out of frame, oversaturated",
  "poorly drawn face, asymmetrical eyes, muddy colors, noise",
  "amateur, sketch, unfinished, low detail, bad proportions",
  "mutated hands, poorly drawn, extra limbs, disfigured, grainy",
  "text, signature, username, frame, border, cropped head",
] as const;

const MODEL_PROMPT_PREFIXES: Record<string, readonly string[]> = {
  "wai-illustrious": [
    "masterpiece, best quality, absurdres,",
    "highres, ultra-detailed, illustration,",
  ],
  "nova-3d-cg-xl": [
    "3d, cg, rendered portrait,",
    "cgi character render, volumetric light,",
  ],
  "z-image-turbo-a100": ["anime portrait,", "stylized character art,"],
  "flux-2-klein-9b": ["expressive anime portrait,", "cinematic anime character artwork,"],
  klein: ["expressive anime portrait,", "cinematic anime character artwork,"],
  anima: ["anime illustration,", "modern anime portrait,"],
  fwaun: ["anime character art,", "expressive anime portrait,"],
  kiwimix: ["detailed anime portrait,", "vivid anime illustration,"],
  "rin-anime-blend": ["anime, detailed eyes,", "1character, anime style portrait,"],
  "rin-anime-popcute": ["cute anime portrait,", "pop anime style,"],
  "nova-furry-xl": ["anthro portrait,", "detailed furry character,"],
  "scyrax-pastel": ["soft pastel anime,", "dreamy anime portrait,"],
  "ani-detox": ["dark fantasy anime,", "dramatic anime portrait,"],
  "crystal-cuteness": ["cute detailed portrait,", "sparkling anime style,"],
  "veretoon-v10": ["bold anime illustration,", "dynamic character portrait,"],
  __default__: ["character portrait,", "detailed portrait,"],
};

/** Category → models that suit the theme (used when building combo queues). */
const CATEGORY_MODEL_AFFINITY: Record<string, readonly string[]> = {
  mythic_beasts: ["wai-illustrious", "nova-furry-xl", "nova-3d-cg-xl", "veretoon-v10", "flux-2-klein-9b"],
  abyssal_depths: ["ani-detox", "wai-illustrious", "rin-anime-blend", "nova-3d-cg-xl", "fwaun"],
  fae_sylvan: ["scyrax-pastel", "crystal-cuteness", "rin-anime-popcute", "kiwimix", "fwaun"],
  wild_frontier: ["nova-furry-xl", "fwaun", "flux-2-klein-9b", "veretoon-v10", "kiwimix"],
  undead_legion: ["ani-detox", "wai-illustrious", "rin-anime-blend", "veretoon-v10"],
  dark_arcane: ["ani-detox", "wai-illustrious", "nova-3d-cg-xl", "rin-anime-blend"],
  celestial_orders: ["wai-illustrious", "crystal-cuteness", "rin-anime-popcute", "z-image-turbo-a100"],
  elemental_cosmic: ["nova-3d-cg-xl", "wai-illustrious", "z-image-turbo-a100", "flux-2-klein-9b"],
  eastern_spirits: ["rin-anime-blend", "rin-anime-popcute", "kiwimix", "wai-illustrious", "scyrax-pastel"],
  brutish_horde: ["veretoon-v10", "ani-detox", "nova-furry-xl", "fwaun", "flux-2-klein-9b"],
};

function modelCooldown(): number {
  const n = Number(process.env.ADMIN_GENERATION_MODEL_COOLDOWN ?? 4);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 4;
}

function modelStyleBucket(modelId: string): string {
  if (modelId === "wai-illustrious") return "premium";
  if (modelId === "nova-3d-cg-xl") return "cgi";
  if (modelId === "z-image-turbo-a100") return "turbo";
  if (["flux-2-klein-9b", "klein", "anima", "fwaun", "kiwimix"].includes(modelId)) return "klein";
  if (["rin-anime-blend", "rin-anime-popcute"].includes(modelId)) return "rin";
  if (modelId === "nova-furry-xl") return "furry";
  return "sdxl";
}

export interface AdminModelPick {
  modelId: string;
  steps?: number;
  cfg?: number;
  scheduler?: string;
  seed?: number;
  promptPrefix?: string;
  promptSuffix?: string;
  negativePrompt?: string;
}

export interface AdminModelPickOptions {
  cyclePath?: string;
  /** Collection category id — biases toward thematic models. */
  category?: string;
}

type CycleState = {
  pickQueue: AdminModelPick[];
  pickQueueIndex: number;
  roundRobinIndex: number;
  recentModels: string[];
  lastPick?: AdminModelPick;
};

const DEFAULT_BASE_URL =
  "https://us-central1-dreambees-alchemist.cloudfunctions.net/adminGeneration";

function adminBaseUrl(): string {
  return (process.env.ADMIN_GENERATION_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function adminKey(): string | null {
  const key = process.env.ADMIN_GENERATION_KEY?.trim();
  return key || null;
}

function configuredModels(): string[] {
  const raw = process.env.ADMIN_GENERATION_MODELS?.trim();
  if (!raw) return [...DEFAULT_ADMIN_PORTRAIT_MODELS];
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

export function adminGenerationConfigured(): boolean {
  return Boolean(adminKey());
}

function rotationMode(): "shuffle" | "round-robin" {
  const raw = process.env.ADMIN_GENERATION_ROTATION?.trim().toLowerCase();
  if (raw === "round-robin" || raw === "sequential") return "round-robin";
  return "shuffle";
}

function randomSeed(): number {
  return Math.floor(Math.random() * 2_147_483_647);
}

function pollTimeoutForModel(modelId: string): number {
  const override = Number(process.env.ADMIN_GENERATION_POLL_TIMEOUT_MS);
  if (Number.isFinite(override) && override > 0) return override;
  if (modelId === ADMIN_FAST_FALLBACK_MODEL) return 120_000;
  if (modelId === "wai-illustrious" || modelId === "nova-3d-cg-xl") return 600_000;
  return 360_000;
}

/** Builds a deck that alternates style families before reshuffling. */
export function buildVarietyDeck(models: string[], recentModels: string[] = []): string[] {
  const allowed = new Set(models);
  const cooldown = new Set(recentModels.slice(-modelCooldown()));
  const pools = MODEL_STYLE_FAMILIES.map((family) =>
    family.filter((modelId) => allowed.has(modelId) && !cooldown.has(modelId)),
  );
  const fallbackPools = MODEL_STYLE_FAMILIES.map((family) =>
    family.filter((modelId) => allowed.has(modelId)),
  ).filter((family) => family.length > 0);

  const activePools = pools.some((family) => family.length > 0) ? pools : fallbackPools;
  const working = activePools.map((family) => [...family]);

  const deck: string[] = [];
  let remaining = working.reduce((sum, family) => sum + family.length, 0);
  while (remaining > 0) {
    for (const family of working) {
      if (!family.length) continue;
      const pickIndex = Math.floor(Math.random() * family.length);
      deck.push(family.splice(pickIndex, 1)[0]!);
      remaining -= 1;
    }
  }
  return deck;
}

function paramPoolForModel(modelId: string): readonly { steps: number; cfg: number; scheduler: string }[] {
  return MODEL_PARAM_ROTATIONS[modelId] ?? SDXL_PARAMS;
}

function combosPerModel(): number {
  const n = Number(process.env.ADMIN_GENERATION_COMBOS_PER_MODEL ?? 4);
  return Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), 8) : 4;
}

function shuffleInPlace<T>(items: T[]): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
}

function fixConsecutiveModels(queue: AdminModelPick[]): void {
  for (let i = 1; i < queue.length; i++) {
    if (queue[i]!.modelId !== queue[i - 1]!.modelId) continue;
    for (let j = i + 1; j < queue.length; j++) {
      if (queue[j]!.modelId !== queue[i - 1]!.modelId) {
        [queue[i], queue[j]] = [queue[j]!, queue[i]!];
        break;
      }
    }
  }
}

function buildCombosForModel(modelId: string, count: number): AdminModelPick[] {
  const params = paramPoolForModel(modelId);
  const suffixPool = PROMPT_SUFFIX_POOLS[modelStyleBucket(modelId)] ?? PROMPT_SUFFIX_POOLS.sdxl;
  const prefixPool = MODEL_PROMPT_PREFIXES[modelId] ?? MODEL_PROMPT_PREFIXES.__default__;
  const combos: AdminModelPick[] = [];
  for (let i = 0; i < count; i++) {
    const param = params[i % params.length]!;
    combos.push({
      modelId,
      steps: param.steps,
      cfg: param.cfg,
      scheduler: param.scheduler,
      seed: randomSeed(),
      promptPrefix: prefixPool[i % prefixPool.length],
      promptSuffix: suffixPool[i % suffixPool.length]!,
      negativePrompt: NEGATIVE_PROMPT_POOL[i % NEGATIVE_PROMPT_POOL.length]!,
    });
  }
  return combos;
}

/** Full style profiles (model + params + tags) shuffled for max variety before repeat. */
export function buildVarietyComboQueue(
  models: string[],
  recentModels: string[] = [],
  category?: string,
): AdminModelPick[] {
  const allowed = new Set(models);
  const perModel = combosPerModel();
  const queue: AdminModelPick[] = [];
  for (const modelId of models) {
    queue.push(...buildCombosForModel(modelId, perModel));
  }

  shuffleInPlace(queue);
  fixConsecutiveModels(queue);

  if (category) {
    const cooldown = new Set(recentModels.slice(-modelCooldown()));
    const affinity = (CATEGORY_MODEL_AFFINITY[category] ?? []).filter((m) => allowed.has(m));
    const preferred =
      affinity.find((m) => !cooldown.has(m)) ?? affinity[0] ?? queue[0]?.modelId;
    if (preferred) {
      const idx = queue.findIndex((p) => p.modelId === preferred);
      if (idx > 0) queue.unshift(queue.splice(idx, 1)[0]!);
    }
  }

  return queue;
}

export function buildPickForModel(modelId: string): AdminModelPick {
  return buildCombosForModel(modelId, 1)[0]!;
}

function loadCycleState(file: string): CycleState {
  if (!fs.existsSync(file)) {
    return { pickQueue: [], pickQueueIndex: 0, roundRobinIndex: 0, recentModels: [] };
  }
  try {
    const json = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<CycleState> & {
      index?: number;
      deck?: string[];
      deckIndex?: number;
      paramIndices?: Record<string, number>;
    };
    const recentModels = Array.isArray(json.recentModels)
      ? json.recentModels.filter((m): m is string => typeof m === "string")
      : [];
    const pickQueue = Array.isArray(json.pickQueue)
      ? json.pickQueue.filter(
          (p): p is AdminModelPick =>
            Boolean(p) && typeof p === "object" && typeof (p as AdminModelPick).modelId === "string",
        )
      : [];
    return {
      pickQueue,
      pickQueueIndex:
        typeof json.pickQueueIndex === "number" && json.pickQueueIndex >= 0 ? json.pickQueueIndex : 0,
      roundRobinIndex:
        typeof json.roundRobinIndex === "number" && json.roundRobinIndex >= 0
          ? json.roundRobinIndex
          : typeof json.index === "number" && json.index >= 0
            ? json.index
            : 0,
      recentModels,
      lastPick: json.lastPick,
    };
  } catch {
    return { pickQueue: [], pickQueueIndex: 0, roundRobinIndex: 0, recentModels: [] };
  }
}

function saveCycleState(file: string, state: CycleState): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
}

/** How many pre-built style combos remain before the queue reshuffles. */
export function adminVarietyQueueRemaining(cyclePath?: string): number {
  const file = cyclePath ?? path.join(process.cwd(), ".tmp/gacha/admin-model-cycle.json");
  const state = loadCycleState(file);
  return Math.max(0, state.pickQueue.length - state.pickQueueIndex);
}

/** Picks the next full style profile (model + params + tags) for maximum variety. */
export function nextAdminModelPick(options?: AdminModelPickOptions | string): AdminModelPick {
  const opts: AdminModelPickOptions =
    typeof options === "string" ? { cyclePath: options } : (options ?? {});
  const models = configuredModels();
  const file = opts.cyclePath ?? path.join(process.cwd(), ".tmp/gacha/admin-model-cycle.json");
  const state = loadCycleState(file);
  const mode = rotationMode();

  let pick: AdminModelPick;
  if (mode === "round-robin") {
    const modelId = models[state.roundRobinIndex % models.length] ?? models[0] ?? "flux-2-klein-9b";
    state.roundRobinIndex += 1;
    pick = buildPickForModel(modelId);
  } else {
    if (!state.pickQueue.length || state.pickQueueIndex >= state.pickQueue.length) {
      state.pickQueue = buildVarietyComboQueue(models, state.recentModels, opts.category);
      state.pickQueueIndex = 0;
    }
    pick = { ...state.pickQueue[state.pickQueueIndex]!, seed: randomSeed() };
    state.pickQueueIndex += 1;
  }

  state.recentModels = [...state.recentModels, pick.modelId].slice(-modelCooldown());
  state.lastPick = pick;
  saveCycleState(file, state);
  return pick;
}

/** Persists rotation state so each base portrait uses the next admin model. */
export function nextAdminModel(options?: AdminModelPickOptions | string): string {
  return nextAdminModelPick(options).modelId;
}

function adminHeaders(): Record<string, string> {
  const key = adminKey();
  if (!key) throw new Error("ADMIN_GENERATION_KEY is not configured");
  return { "X-Admin-Generation-Key": key };
}

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export interface AdminGenerateInput {
  prompt: string;
  modelId?: string;
  aspectRatio?: string;
  idempotencyKey?: string;
  negativePrompt?: string;
  promptPrefix?: string;
  promptSuffix?: string;
  steps?: number;
  cfg?: number;
  scheduler?: string;
  seed?: number;
  category?: string;
}

export function enrichAdminPrompt(prompt: string, pick: AdminModelPick): string {
  let result = prompt.trim();
  const prefix = pick.promptPrefix?.trim();
  if (prefix && !result.toLowerCase().startsWith(prefix.toLowerCase().slice(0, 12))) {
    result = `${prefix} ${result}`;
  }
  const suffix = pick.promptSuffix?.trim();
  if (suffix && !result.toLowerCase().includes(suffix.toLowerCase())) {
    result = `${result}, ${suffix}`;
  }
  return result;
}

interface AdminGenerateResponse {
  success?: boolean;
  requestId?: string;
  error?: string;
}

interface AdminJobResponse {
  success?: boolean;
  status?: string;
  imageUrl?: string | null;
  error?: string | null;
}

function resolveAdminPick(input: AdminGenerateInput): AdminModelPick {
  if (!input.modelId) {
    return nextAdminModelPick(input.category ? { category: input.category } : undefined);
  }
  const hasExplicitPick =
    input.steps !== undefined ||
    input.cfg !== undefined ||
    input.scheduler !== undefined ||
    input.seed !== undefined ||
    input.promptPrefix !== undefined ||
    input.promptSuffix !== undefined ||
    input.negativePrompt !== undefined;
  if (hasExplicitPick) {
    return {
      modelId: input.modelId,
      steps: input.steps,
      cfg: input.cfg,
      scheduler: input.scheduler,
      seed: input.seed,
      promptPrefix: input.promptPrefix,
      promptSuffix: input.promptSuffix,
      negativePrompt: input.negativePrompt,
    };
  }
  return buildPickForModel(input.modelId);
}

/** Submits a job and polls until completed or failed. */
export async function generateAdminImage(input: AdminGenerateInput): Promise<GenResult> {
  if (!adminKey()) {
    return { ok: false, error: "ADMIN_GENERATION_KEY is not configured" };
  }

  const resolved = resolveAdminPick(input);
  const body: Record<string, unknown> = {
    prompt: enrichAdminPrompt(input.prompt, resolved),
    modelId: resolved.modelId,
    aspectRatio: input.aspectRatio ?? "1:1",
  };
  if (resolved.negativePrompt) body.negative_prompt = resolved.negativePrompt;
  if (typeof resolved.steps === "number") body.steps = resolved.steps;
  if (typeof resolved.cfg === "number") body.cfg = resolved.cfg;
  if (resolved.scheduler) body.scheduler = resolved.scheduler;
  if (typeof resolved.seed === "number") body.seed = resolved.seed;
  if (input.idempotencyKey) body.idempotencyKey = input.idempotencyKey;

  let enqueueRes: Response;
  try {
    enqueueRes = await fetch(`${adminBaseUrl()}/generate`, {
      method: "POST",
      headers: { ...adminHeaders(), "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    console.warn(`Admin generation endpoint request failed (${err}), falling back to OpenRouter...`);
    const { handleAvatar } = await import("./openrouter");
    return handleAvatar({
      action: "generate",
      prompt: body.prompt as string,
      model: "google/gemini-2.5-flash-image",
    });
  }

  let enqueueJson: AdminGenerateResponse;
  try {
    enqueueJson = (await enqueueRes.json()) as AdminGenerateResponse;
  } catch {
    console.warn(`Admin generation returned non-JSON status ${enqueueRes.status}, falling back to OpenRouter...`);
    const { handleAvatar } = await import("./openrouter");
    return handleAvatar({
      action: "generate",
      prompt: body.prompt as string,
      model: "google/gemini-2.5-flash-image",
    });
  }

  if (!enqueueRes.ok || !enqueueJson.requestId) {
    console.warn(`Admin generation enqueue failed (${enqueueRes.status}), falling back to OpenRouter...`);
    const { handleAvatar } = await import("./openrouter");
    return handleAvatar({
      action: "generate",
      prompt: body.prompt as string,
      model: "google/gemini-2.5-flash-image",
    });
  }

  const requestId = enqueueJson.requestId;
  const timeoutMs = pollTimeoutForModel(resolved.modelId);
  const pollMs = Number(process.env.ADMIN_GENERATION_POLL_INTERVAL_MS ?? 1_000);
  const started = Date.now();

  while (Date.now() - started < timeoutMs) {
    await sleep(pollMs);
    let pollRes: Response;
    try {
      pollRes = await fetch(`${adminBaseUrl()}/jobs/${encodeURIComponent(requestId)}`, {
        headers: adminHeaders(),
      });
    } catch (err) {
      return { ok: false, error: `Admin job poll failed: ${String(err)}` };
    }

    let job: AdminJobResponse;
    try {
      job = (await pollRes.json()) as AdminJobResponse;
    } catch {
      return { ok: false, error: `Admin job poll returned invalid JSON (${pollRes.status})` };
    }

    if (!pollRes.ok) {
      return { ok: false, error: job.error ?? `Admin job poll failed (${pollRes.status})` };
    }

    if (job.status === "completed" && job.imageUrl) {
      return { ok: true, imageUrl: job.imageUrl };
    }
    if (job.status === "failed") {
      return { ok: false, error: job.error ?? "Admin generation job failed" };
    }
  }

  return { ok: false, error: `Admin generation timed out after ${timeoutMs}ms` };
}

/** Downloads image bytes from a CDN URL or data URL. */
export async function downloadImageBytes(imageUrl: string): Promise<
  { ok: true; body: Buffer; contentType: string } | { ok: false; error: string }
> {
  if (imageUrl.startsWith("data:")) {
    const comma = imageUrl.indexOf(",");
    if (comma === -1) return { ok: false, error: "invalid_image_data" };
    const header = imageUrl.slice(5, comma);
    const contentType = header.split(";")[0] || "image/png";
    try {
      return { ok: true, body: Buffer.from(imageUrl.slice(comma + 1), "base64"), contentType };
    } catch {
      return { ok: false, error: "invalid_image_data" };
    }
  }

  if (!imageUrl.startsWith("http://") && !imageUrl.startsWith("https://")) {
    return { ok: false, error: "unexpected_image_url_shape" };
  }

  try {
    const res = await fetch(imageUrl);
    if (!res.ok) return { ok: false, error: `image_download_failed_${res.status}` };
    const contentType = res.headers.get("content-type") ?? "application/octet-stream";
    return { ok: true, body: Buffer.from(await res.arrayBuffer()), contentType };
  } catch (err) {
    return { ok: false, error: `image_download_unavailable_${String(err)}` };
  }
}
