import { config } from "../config";

/**
 * Verifies a Firebase ID token: claims validation + optional Google lookup.
 * Port of backend/lib/avatar_backend/firebase_auth.ex (verify_token/1).
 *
 * When VERIFY_FIREBASE_SIGNATURE=false (tests / local), only the claims are
 * checked against the project id — no network call. Otherwise the token is
 * confirmed against Google's identitytoolkit accounts:lookup endpoint.
 */

const MAX_TOKEN_AGE_SECONDS = 3600;
const MAX_CLOCK_SKEW_SECONDS = 300;

export interface FirebaseClaims {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  iss?: string;
  aud?: string;
  firebase?: { sign_in_provider?: string };
}

export type VerifyResult =
  | { ok: true; claims: FirebaseClaims }
  | { ok: false; error: string };

function base64UrlDecode(input: string): string | null {
  try {
    let b64 = input.replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4;
    if (pad === 2) b64 += "==";
    else if (pad === 3) b64 += "=";
    return Buffer.from(b64, "base64").toString("utf8");
  } catch {
    return null;
  }
}

function decodeJwtPayload(token: string): FirebaseClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const json = base64UrlDecode(parts[1]);
  if (!json) return null;
  try {
    return JSON.parse(json) as FirebaseClaims;
  } catch {
    return null;
  }
}

const UID_RE = /^[A-Za-z0-9._-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkClaims(payload: FirebaseClaims): string | null {
  const now = Math.floor(Date.now() / 1000);
  const projectId = config.firebase.projectId;
  if (!projectId) return "missing_project_id";

  const issuer = `https://securetoken.google.com/${projectId}`;
  const { exp, iat, auth_time, iss, aud, sub } = payload;

  if (typeof exp !== "number" || exp < now) return "token_expired";
  if (typeof iat === "number" && iat > now + MAX_CLOCK_SKEW_SECONDS) return "issued_in_future";
  if (typeof auth_time !== "number") return "missing_auth_time";
  if (auth_time > now + MAX_CLOCK_SKEW_SECONDS) return "auth_time_in_future";
  if (now - auth_time > MAX_TOKEN_AGE_SECONDS) return "auth_session_stale";
  if (iss !== issuer) return "invalid_issuer";
  if (aud !== projectId) return "invalid_audience";

  const provider = payload.firebase?.sign_in_provider;
  if (provider === "anonymous") return "anonymous_auth";
  if (provider !== "google.com") return "unsupported_auth_provider";
  if (payload.email_verified === false) return "email_not_verified";
  if (!payload.email || !EMAIL_RE.test(payload.email)) return "missing_email";
  if (!sub || sub.length > 128 || !UID_RE.test(sub)) return "invalid_subject";
  return null;
}

async function verifyWithGoogle(token: string, payload: FirebaseClaims): Promise<string | null> {
  if (!config.verifyFirebaseSignature) return null;
  const apiKey = config.firebase.apiKey;
  if (!apiKey) return "missing_firebase_api_key";

  const url = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
    apiKey,
  )}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
    });
  } catch {
    return "firebase_lookup_unavailable";
  }
  if (!res.ok) return `firebase_lookup_failed_${res.status}`;

  const data = (await res.json().catch(() => null)) as {
    users?: Array<{ localId?: string; disabled?: boolean; emailVerified?: boolean }>;
  } | null;
  const user = data?.users?.[0];
  if (!user?.localId) return "firebase_lookup_rejected_token";
  if (user.disabled === true) return "account_disabled";
  if (user.emailVerified === false) return "email_not_verified";
  if (user.localId !== payload.sub) return "subject_mismatch";
  return null;
}

export async function verifyToken(raw: string | null | undefined): Promise<VerifyResult> {
  if (!raw) return { ok: false, error: "missing_token" };
  let token = raw.trim();
  if (token.toLowerCase().startsWith("bearer ")) token = token.slice(7).trim();
  if (token === "") return { ok: false, error: "missing_token" };
  if (token.length > 8192) return { ok: false, error: "invalid_token" };

  const payload = decodeJwtPayload(token);
  if (!payload) return { ok: false, error: "invalid_token" };

  const claimErr = checkClaims(payload);
  if (claimErr) return { ok: false, error: claimErr };

  const googleErr = await verifyWithGoogle(token, payload);
  if (googleErr) return { ok: false, error: googleErr };

  return { ok: true, claims: payload };
}
