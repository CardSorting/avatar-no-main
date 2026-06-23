/**
 * DreamBees Admin Generation API client (see ADMIN_GENERATION_API.md).
 * Used for collection base / primary portrait renders — cycles models for variety.
 */

import fs from "node:fs";
import path from "node:path";

export type GenResult = { ok: true; imageUrl: string } | { ok: false; error: string };

export const DEFAULT_ADMIN_PORTRAIT_MODELS = [
  "anima",
  "fwaun",
  "kiwimix",
  "nova-furry-xl",
  "scyrax-pastel",
  "ani-detox",
  "rin-anime-blend",
  "rin-anime-popcute",
  "crystal-cuteness",
  "veretoon-v10",
  "wai-illustrious",
  "nova-3d-cg-xl",
  "z-image-turbo-a100",
] as const;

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

/** Persists round-robin index so each base portrait uses the next admin model. */
export function nextAdminModel(cyclePath?: string): string {
  const models = configuredModels();
  const file =
    cyclePath ?? path.join(process.cwd(), ".tmp/gacha/admin-model-cycle.json");
  let index = 0;
  if (fs.existsSync(file)) {
    try {
      const json = JSON.parse(fs.readFileSync(file, "utf8")) as { index?: number };
      index = typeof json.index === "number" && json.index >= 0 ? json.index : 0;
    } catch {
      index = 0;
    }
  }
  const modelId = models[index % models.length] ?? models[0] ?? "anima";
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ index: index + 1, lastModelId: modelId }, null, 2));
  return modelId;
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
  steps?: number;
  cfg?: number;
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

/** Submits a job and polls until completed or failed. */
export async function generateAdminImage(input: AdminGenerateInput): Promise<GenResult> {
  if (!adminKey()) {
    return { ok: false, error: "ADMIN_GENERATION_KEY is not configured" };
  }

  const modelId = input.modelId ?? nextAdminModel();
  const body: Record<string, unknown> = {
    prompt: input.prompt,
    modelId,
    aspectRatio: input.aspectRatio ?? "1:1",
  };
  if (input.negativePrompt) body.negative_prompt = input.negativePrompt;
  if (typeof input.steps === "number") body.steps = input.steps;
  if (typeof input.cfg === "number") body.cfg = input.cfg;
  if (input.idempotencyKey) body.idempotencyKey = input.idempotencyKey;

  let enqueueRes: Response;
  try {
    enqueueRes = await fetch(`${adminBaseUrl()}/generate`, {
      method: "POST",
      headers: { ...adminHeaders(), "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    return { ok: false, error: `Admin generation request failed: ${String(err)}` };
  }

  let enqueueJson: AdminGenerateResponse;
  try {
    enqueueJson = (await enqueueRes.json()) as AdminGenerateResponse;
  } catch {
    return { ok: false, error: `Admin generation returned invalid JSON (${enqueueRes.status})` };
  }

  if (!enqueueRes.ok || !enqueueJson.requestId) {
    return {
      ok: false,
      error: enqueueJson.error ?? `Admin generation enqueue failed (${enqueueRes.status})`,
    };
  }

  const requestId = enqueueJson.requestId;
  const timeoutMs = Number(process.env.ADMIN_GENERATION_POLL_TIMEOUT_MS ?? 300_000);
  const pollMs = Number(process.env.ADMIN_GENERATION_POLL_INTERVAL_MS ?? 2_000);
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
