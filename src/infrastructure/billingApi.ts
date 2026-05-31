/**
 * Backend billing API client (Stripe Checkout).
 */
import { SubscriptionTier } from '../domain/models/UserProfile';
import { getFreshIdToken } from './authToken';
import { getAppCheckHeaderToken } from './appCheck';

const DEFAULT_TIMEOUT_MS = 30_000;

export const BILLING_API_URL =
  process.env.NEXT_PUBLIC_BILLING_API_URL ||
  (process.env.NEXT_PUBLIC_AVATAR_API_URL || 'http://localhost:4000/api/avatar').replace(
    '/api/avatar',
    '/api/billing/checkout'
  );

function billingOrigin(): string {
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return process.env.NEXT_PUBLIC_FRONTEND_ORIGIN || 'http://localhost:3000';
}

async function buildHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${await getFreshIdToken(undefined, forceRefresh)}`,
  };

  const appCheckToken = await getAppCheckHeaderToken();
  if (appCheckToken) {
    headers['X-Firebase-AppCheck'] = appCheckToken;
  }

  return headers;
}

export async function createPlanCheckoutSession(tier: SubscriptionTier): Promise<string> {
  const origin = billingOrigin();
  const payload = {
    type: 'plan',
    tier,
    successUrl: `${origin}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${origin}/billing/cancel`,
  };

  return createCheckoutSession(payload);
}

export async function createTopUpCheckoutSession(
  credits: number,
  amountCents: number
): Promise<string> {
  const origin = billingOrigin();
  const payload = {
    type: 'topup',
    credits,
    amountCents,
    successUrl: `${origin}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${origin}/billing/cancel`,
  };

  return createCheckoutSession(payload);
}

async function createCheckoutSession(payload: Record<string, unknown>): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    let response = await fetch(BILLING_API_URL, {
      method: 'POST',
      credentials: 'omit',
      headers: await buildHeaders(false),
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (response.status === 401) {
      response = await fetch(BILLING_API_URL, {
        method: 'POST',
        credentials: 'omit',
        headers: await buildHeaders(true),
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const message =
        typeof data.error === 'string' ? data.error : 'Unable to start Stripe checkout.';
      throw new Error(message);
    }

    if (typeof data.checkoutUrl !== 'string' || data.checkoutUrl.length === 0) {
      throw new Error('Billing API returned an invalid checkout URL.');
    }

    return data.checkoutUrl;
  } finally {
    clearTimeout(timeout);
  }
}
