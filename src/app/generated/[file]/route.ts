import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { GENERATED_DIR } from "@/lib/generation/image-storage";

/**
 * GET /generated/:file
 * Serves locally-persisted generated images (dev image storage fallback).
 * In production with B2 configured, images are served from the CDN/bucket and
 * this route is unused.
 */
export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  // Prevent path traversal — only a bare filename is allowed.
  if (file.includes("/") || file.includes("..")) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const full = path.join(GENERATED_DIR, file);
  if (!fs.existsSync(full)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const bytes = fs.readFileSync(full);
  const ext = path.extname(file).toLowerCase();
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
