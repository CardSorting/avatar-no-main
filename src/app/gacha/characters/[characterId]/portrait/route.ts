import fs from "node:fs";
import { NextResponse } from "next/server";
import { portraitPath } from "@/lib/gacha/catalog";

/**
 * GET /gacha/characters/:characterId/portrait
 * Streams the character reference PNG from collection/gacha/media with a 1-hour
 * cache header, or 404 when unavailable.
 */
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ characterId: string }> },
) {
  const { characterId } = await params;
  const path = portraitPath(characterId);
  if (!path) {
    return NextResponse.json({ error: "Portrait not found" }, { status: 404 });
  }
  const bytes = fs.readFileSync(path);
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
