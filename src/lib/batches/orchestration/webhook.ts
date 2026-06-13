import crypto from "node:crypto";
import { type Batch } from "./model";

/**
 * Signed batch webhooks (terminal + tier-completion events).
 * Port of backend/lib/avatar_backend/batches/webhook.ex.
 *
 * Fire-and-forget HTTPS POST with an optional HMAC-SHA256 signature header
 * (BATCH_WEBHOOK_SECRET) in the same `t=<ts>,v1=<hex>` shape as the Stripe
 * verifier we already ported. No-op when the batch has no webhook URL.
 */

function webhookSecret(): string | null {
  const v = process.env.BATCH_WEBHOOK_SECRET;
  return v && v !== "" ? v : null;
}

function timeoutMs(): number {
  const n = Number(process.env.BATCH_WEBHOOK_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? n : 10_000;
}

export function buildBody(event: string, payload: Record<string, unknown>): string {
  return JSON.stringify({ event, timestamp: new Date().toISOString(), batch: payload });
}

export function signHeaders(body: string): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "user-agent": "AvatarBackend-Webhook/1.0",
  };
  const secret = webhookSecret();
  if (secret) {
    const ts = Math.floor(Date.now() / 1000);
    const signature = crypto.createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
    headers["x-avatar-signature"] = `t=${ts},v1=${signature}`;
  }
  return headers;
}

/** Fire-and-forget delivery (Webhook.deliver/3). No-op without a webhook URL. */
export function deliverWebhook(batch: Batch, event: string, payload: Record<string, unknown>): void {
  if (!batch.webhookUrl) return;
  const body = buildBody(event, payload);
  const headers = signHeaders(body);
  void (async () => {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs());
      try {
        await fetch(batch.webhookUrl as string, { method: "POST", headers, body, signal: ctrl.signal });
      } finally {
        clearTimeout(timer);
      }
    } catch (e) {
      console.warn(`[batch-webhook] delivery failed url=${batch.webhookUrl}:`, e);
    }
  })();
}
