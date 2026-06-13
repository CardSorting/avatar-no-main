import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { loadIndex } from "@/lib/gacha/catalog";

/**
 * GET /health
 * Port of AvatarBackendWeb.HealthController.show/2 — reports auth mode and
 * catalog readiness.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  let catalogOk = false;
  let characters = 0;
  try {
    const index = loadIndex();
    catalogOk = index.characters.length > 0;
    characters = index.characters.length;
  } catch {
    catalogOk = false;
  }

  return NextResponse.json({
    status: catalogOk ? "ok" : "degraded",
    authMode: config.verifyFirebaseSignature ? "firebase_verified" : "claims_only",
    firebaseProjectConfigured: Boolean(config.firebase.projectId),
    catalog: { ok: catalogOk, characters },
  });
}
