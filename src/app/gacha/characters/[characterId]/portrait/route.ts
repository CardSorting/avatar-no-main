import fs from "node:fs";
import { NextResponse } from "next/server";
import { findCharacter, portraitPath } from "@/lib/gacha/catalog";
import { isMysteryPlaceholderPortrait } from "@/lib/gacha/mystery-portrait";
import { GENERATION_TEASE_URL } from "@/lib/gacha/paths";

function sniffImageContentType(bytes: Buffer): string {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes.length >= 12 && bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (bytes.length >= 6 && bytes.subarray(0, 6).toString("ascii").startsWith("GIF")) return "image/gif";
  return "image/png";
}

/**
 * GET /gacha/characters/:characterId/portrait
 * Streams the character reference image from collection/gacha/media with a 1-hour
 * cache header, or 404 when unavailable.
 */
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ characterId: string }> },
) {
  const { characterId } = await params;
  const character = findCharacter(characterId);
  if (character && isMysteryPlaceholderPortrait(character.imagePath)) {
    return NextResponse.redirect(new URL(GENERATION_TEASE_URL, _req.url), 307);
  }

  const filePath = portraitPath(characterId);
  if (!filePath) {
    return NextResponse.json({ error: "Portrait not found" }, { status: 404 });
  }
  const bytes = fs.readFileSync(filePath);
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": sniffImageContentType(bytes),
      "Cache-Control": "public, max-age=3600",
    },
  });
}
