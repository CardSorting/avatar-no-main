/**
 * Hardened client for the Elixir avatar backend.
 */
import { createIdempotencyKey, getFreshIdToken } from './authToken';
import { getAppCheckHeaderToken } from './appCheck';

const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_TEXT_PAYLOAD_CHARS = 4000;
const MAX_IMAGE_PAYLOAD_CHARS = 25_000_000;

export const AVATAR_API_URL =
  process.env.NEXT_PUBLIC_AVATAR_API_URL || 'http://localhost:4000/api/avatar';

function createRequestId(): string {
  return crypto.randomUUID();
}

function assertAllowedApiUrl(url: string): void {
  let parsed: URL;

  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Avatar API URL is invalid.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Avatar API URL must use http or https.');
  }

  if (typeof window !== 'undefined' && process.env.NODE_ENV === 'production') {
    const pageOrigin = window.location.origin;
    const apiOrigin = parsed.origin;
    if (apiOrigin !== pageOrigin && !process.env.NEXT_PUBLIC_AVATAR_API_URL) {
      throw new Error('Avatar API URL must match the frontend origin in production.');
    }
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Avatar API request timed out. Please try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export type AvatarApiPayload =
  | {
      action: 'generate';
      prompt: string;
      referenceImage?: string;
      model?: string;
    }
  | {
      action: 'edit';
      base64Image: string;
      instruction: string;
      model?: string;
    };

function assertPayloadWithinMemoryBudget(payload: AvatarApiPayload): void {
  const prompt = payload.action === 'generate' ? payload.prompt : payload.instruction;
  if (prompt.length > MAX_TEXT_PAYLOAD_CHARS) {
    throw new Error(`Prompt is too large. Keep it under ${MAX_TEXT_PAYLOAD_CHARS.toLocaleString()} characters.`);
  }

  const imagePayload =
    payload.action === 'generate' ? payload.referenceImage : payload.base64Image;
  if (imagePayload && imagePayload.length > MAX_IMAGE_PAYLOAD_CHARS) {
    throw new Error('Image payload is too large. Use a smaller source image before generating.');
  }
}

export async function parseAvatarApiError(response: Response): Promise<string> {
  const data = await response.json().catch(() => ({}));
  if (typeof data.error === 'string' && data.error.length > 0) {
    return data.error;
  }
  return `Avatar API failed: ${response.statusText}`;
}

export async function postAvatarRequest(
  payload: AvatarApiPayload,
  options: { forceRefresh?: boolean; idempotencyKey?: string; requestId?: string } = {}
): Promise<Response> {
  assertAllowedApiUrl(AVATAR_API_URL);
  assertPayloadWithinMemoryBudget(payload);

  const idempotencyKey = options.idempotencyKey ?? createIdempotencyKey();
  const requestId = options.requestId ?? createRequestId();
  const body = JSON.stringify(payload);

  const buildHeaders = async (forceRefresh: boolean) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${await getFreshIdToken(undefined, forceRefresh)}`,
      'Idempotency-Key': idempotencyKey,
      'X-Request-Id': requestId,
    };

    const appCheckToken = await getAppCheckHeaderToken();
    if (appCheckToken) {
      headers['X-Firebase-AppCheck'] = appCheckToken;
    }

    return headers;
  };

  let response = await fetchWithTimeout(AVATAR_API_URL, {
    method: 'POST',
    credentials: 'omit',
    headers: await buildHeaders(options.forceRefresh ?? false),
    body,
  });

  if (response.status === 401) {
    response = await fetchWithTimeout(AVATAR_API_URL, {
      method: 'POST',
      credentials: 'omit',
      headers: await buildHeaders(true),
      body,
    });
  }

  return response;
}
