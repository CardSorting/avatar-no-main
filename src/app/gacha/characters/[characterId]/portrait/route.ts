import fs from "node:fs";
import { NextResponse } from "next/server";
import { findCharacter, portraitPath } from "@/lib/gacha/catalog";
import { isMysteryPlaceholderPortrait, generationBasePath } from "@/lib/gacha/mystery-portrait";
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
 * cache header, or falls back to one shared gacha placeholder (direct bytes, no redirects).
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

  // 1. If any user has opened/collected this character from a pack, proxy the remote generated card image
  const baseImageUrl = await getCharacterBaseImageUrl(characterId);
  if (baseImageUrl) {
    try {
      const res = await fetch(baseImageUrl);
      if (res.ok) {
        const arrayBuffer = await res.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        return new NextResponse(bytes, {
          status: 200,
          headers: {
            "Content-Type": res.headers.get("content-type") || "image/png",
            "Cache-Control": "public, max-age=3600, stale-while-revalidate=600",
          },
        });
      }
    } catch (e) {
      console.error(`[portrait-route] failed to proxy remote base image ${baseImageUrl}:`, e);
    }
  }

  const placeholderPath = generationBasePath();

  // 2. Mystery collections use the shared user-facing placeholder.
  if (isMysteryPlaceholderPortrait(character.imagePath)) {
    if (fs.existsSync(placeholderPath)) {
      const bytes = fs.readFileSync(placeholderPath);
      return new NextResponse(new Uint8Array(bytes), {
        status: 200,
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=600",
        },
      });
    }
  }

  // 3. Custom art remains visible when present; every missing portrait shares
  // the same fallback file instead of requiring a per-collection copy.
  const filePath = portraitPath(characterId);
  const pathServing = (filePath && fs.existsSync(filePath)) ? filePath : placeholderPath;

  try {
    const stat = fs.statSync(pathServing);
    const mtime = stat.mtimeMs.toString();
    const ifNoneMatch = _req.headers.get("if-none-match");
    if (ifNoneMatch === mtime) {
      return new NextResponse(null, { status: 304 });
    }

    const bytes = fs.readFileSync(pathServing);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": sniffImageContentType(bytes),
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=600",
        "ETag": mtime,
      },
    });
  } catch {
    return NextResponse.json({ error: "Portrait not found" }, { status: 404 });
  }
}
