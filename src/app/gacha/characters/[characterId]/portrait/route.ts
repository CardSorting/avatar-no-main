import fs from "node:fs";
import { NextResponse } from "next/server";
import { findCharacter, portraitPath } from "@/lib/gacha/catalog";
import { isMysteryPlaceholderPortrait } from "@/lib/gacha/mystery-portrait";
import { GENERATION_TEASE_URL } from "@/lib/gacha/paths";
import { getCharacterBaseImageUrl } from "@/lib/gacha/registry";
import { ensureHydrated } from "@/lib/store";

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
 * cache header, or redirects/falls back to placeholder or base image.
 */
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ characterId: string }> },
) {
  await ensureHydrated();
  const { characterId } = await params;
  const character = findCharacter(characterId);

  if (!character) {
    return NextResponse.json({ error: "Character not found" }, { status: 404 });
  }

  // 1. If any user has opened/collected this character from a pack, use the generated card as the base image
  const baseImageUrl = await getCharacterBaseImageUrl(characterId);
  if (baseImageUrl) {
    const res = NextResponse.redirect(new URL(baseImageUrl, _req.url), 307);
    res.headers.set("Cache-Control", "public, max-age=300, stale-while-revalidate=60");
    return res;
  }

  // 2. If no card has been opened/generated, check if it's a mystery placeholder
  if (isMysteryPlaceholderPortrait(character.imagePath)) {
    const res = NextResponse.redirect(new URL(GENERATION_TEASE_URL, _req.url), 307);
    res.headers.set("Cache-Control", "public, max-age=60, stale-while-revalidate=30");
    return res;
  }

  // 3. For standard characters, try to serve their reference art from local file
  const filePath = portraitPath(characterId);
  if (!filePath) {
    // Fail-soft: fallback to placeholder if local file is missing (e.g. deployed)
    const res = NextResponse.redirect(new URL(GENERATION_TEASE_URL, _req.url), 307);
    res.headers.set("Cache-Control", "public, max-age=60, stale-while-revalidate=30");
    return res;
  }

  try {
    const stat = fs.statSync(filePath);
    const mtime = stat.mtimeMs.toString();
    const ifNoneMatch = _req.headers.get("if-none-match");
    if (ifNoneMatch === mtime) {
      return new NextResponse(null, { status: 304 });
    }

    const bytes = fs.readFileSync(filePath);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": sniffImageContentType(bytes),
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=600",
        "ETag": mtime,
      },
    });
  } catch {
    // Fail-soft: fallback to placeholder on reading error
    const res = NextResponse.redirect(new URL(GENERATION_TEASE_URL, _req.url), 307);
    res.headers.set("Cache-Control", "public, max-age=60, stale-while-revalidate=30");
    return res;
  }
}
