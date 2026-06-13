import { NextResponse } from "next/server";
import { currentBanner } from "@/lib/gacha/rotation";

/**
 * GET /api/gacha/rotation
 * Port of AvatarBackendWeb.GachaController.rotation/2.
 * Returns the featured banner (full collection catalog) in camelCase JSON.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const banner = currentBanner();
    return NextResponse.json(banner);
  } catch {
    return NextResponse.json({ error: "Gacha catalog unavailable" }, { status: 503 });
  }
}
