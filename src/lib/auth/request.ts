import { NextResponse } from "next/server";

/** Rejects cross-site browser mutations that carry the session cookie. */
export function rejectCrossSiteMutation(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;

  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost ?? request.headers.get("host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const expectedOrigin = host
    ? `${forwardedProto ?? new URL(request.url).protocol.replace(":", "") }://${host}`
    : new URL(request.url).origin;

  return origin === expectedOrigin
    ? null
    : NextResponse.json({ error: "Cross-site request rejected" }, { status: 403 });
}
