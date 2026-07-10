import fs from "node:fs";
import { NextResponse } from "next/server";
import { generationBasePath } from "@/lib/gacha/mystery-portrait";

/**
 * GET /gacha/assets/generation-tease
 * Shared collection placeholder for catalog/reveal UI only (not used in generation).
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const path = generationBasePath();
  if (!fs.existsSync(path)) {
    return NextResponse.json({ error: "Generation tease asset not found" }, { status: 404 });
  }
  const bytes = fs.readFileSync(path);
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
