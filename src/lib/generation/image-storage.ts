import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Stores generated avatar images in an S3-compatible Backblaze B2 bucket.
 *
 * - When B2 is fully configured, images upload via AWS SigV4 and return a public
 *   CDN URL in the canonical /file/<bucket>/<key> shape.
 * - When B2 is not configured, data URLs persist under GENERATED_DIR and are
 *   served from /generated/:file (local dev and OPENROUTER_MOCK runs).
 */

const SERVICE = "s3";
const TERMINAL = "aws4_request";
const DEFAULT_CACHE_CONTROL = "public, max-age=31536000, immutable";
const DEFAULT_MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const GENERATED_DIR = process.env.GENERATED_DIR || path.join(process.cwd(), ".tmp", "generated");

interface B2Config {
  endpoint: string;
  region: string;
  bucket: string;
  keyId: string;
  appKey: string;
  publicUrl: string;
  cacheControl: string;
}

type StoreResult = { ok: true; url: string } | { ok: false; error: string };

function present(v: string | undefined): boolean {
  return typeof v === "string" && v.trim() !== "";
}

function b2Config(): { mode: "disabled" } | { mode: "enabled"; cfg: B2Config } | { mode: "error"; missing: string[] } {
  const values = {
    b2_endpoint: process.env.B2_ENDPOINT,
    b2_region: process.env.B2_REGION,
    b2_bucket: process.env.B2_BUCKET,
    b2_key_id: process.env.B2_KEY_ID,
    b2_app_key: process.env.B2_APP_KEY,
    b2_public_url: process.env.B2_PUBLIC_URL,
  };
  const uploadKeys = ["b2_endpoint", "b2_region", "b2_bucket", "b2_key_id", "b2_app_key"] as const;
  const anyPresent = uploadKeys.some((k) => present(values[k]));
  if (!anyPresent) return { mode: "disabled" };

  const required = [...uploadKeys, "b2_public_url"] as const;
  const missing = required.filter((k) => !present(values[k]));
  if (missing.length) return { mode: "error", missing };

  return {
    mode: "enabled",
    cfg: {
      endpoint: values.b2_endpoint!.replace(/\/+$/, ""),
      region: values.b2_region!,
      bucket: values.b2_bucket!,
      keyId: values.b2_key_id!,
      appKey: values.b2_app_key!,
      publicUrl: values.b2_public_url!.replace(/\/+$/, ""),
      cacheControl: process.env.B2_CACHE_CONTROL || DEFAULT_CACHE_CONTROL,
    },
  };
}

interface LoadedImage {
  body: Buffer;
  contentType: string;
}

function detectContentType(body: Buffer): string | null {
  if (body.length >= 8 && body[0] === 0x89 && body[1] === 0x50 && body[2] === 0x4e && body[3] === 0x47) return "image/png";
  if (body.length >= 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) return "image/jpeg";
  if (body.length >= 6) {
    const head = body.toString("ascii", 0, 6);
    if (head === "GIF87a" || head === "GIF89a") return "image/gif";
  }
  if (body.length >= 12 && body.toString("ascii", 0, 4) === "RIFF" && body.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

async function loadImage(source: string): Promise<{ ok: true; image: LoadedImage } | { ok: false; error: string }> {
  let body: Buffer;
  if (source.startsWith("data:")) {
    const comma = source.indexOf(",");
    if (comma === -1) return { ok: false, error: "invalid_image_data" };
    try {
      body = Buffer.from(source.slice(comma + 1), "base64");
    } catch {
      return { ok: false, error: "invalid_image_data" };
    }
  } else if (source.startsWith("http://") || source.startsWith("https://")) {
    try {
      const res = await fetch(source);
      if (!res.ok) return { ok: false, error: `image_download_failed_${res.status}` };
      body = Buffer.from(await res.arrayBuffer());
    } catch (e) {
      return { ok: false, error: `image_download_unavailable_${String(e)}` };
    }
  } else if (source.startsWith("/generated/")) {
    try {
      const filePath = path.join(GENERATED_DIR, path.basename(source));
      body = fs.readFileSync(filePath);
    } catch {
      return { ok: false, error: "local_image_not_found" };
    }
  } else {
    try {
      body = Buffer.from(source, "base64");
    } catch {
      return { ok: false, error: "invalid_image_data" };
    }
  }

  if (body.length === 0) return { ok: false, error: "empty_image_data" };
  if (body.length > DEFAULT_MAX_IMAGE_BYTES) return { ok: false, error: "image_too_large" };
  const contentType = detectContentType(body);
  if (!contentType) return { ok: false, error: "unsupported_image_type" };
  return { ok: true, image: { body, contentType } };
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}
function hmac(key: Buffer | string, value: string): Buffer {
  return crypto.createHmac("sha256", key).update(value).digest();
}
function signingKey(secret: string, shortDate: string, region: string): Buffer {
  return hmac(hmac(hmac(hmac("AWS4" + secret, shortDate), region), SERVICE), TERMINAL);
}

function uriPath(parts: string[]): string {
  return parts
    .flatMap((p) => p.split("/").filter(Boolean))
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

function extensionFor(contentType: string): string {
  if (contentType === "image/jpeg") return ".jpg";
  if (contentType === "image/webp") return ".webp";
  if (contentType === "image/gif") return ".gif";
  return ".png";
}

function safeSegment(value: string): string {
  return value.replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 160);
}

function objectKey(uid: string, requestId: string, contentType: string): string {
  return `avatars/${safeSegment(uid)}/${safeSegment(requestId)}${extensionFor(contentType)}`;
}

function publicUrl(cfg: B2Config, key: string): string {
  try {
    const u = new URL(cfg.publicUrl);
    if (u.pathname && u.pathname !== "" && u.pathname !== "/") {
      return `${cfg.publicUrl}/${uriPath([key])}`;
    }
    return `${cfg.publicUrl}/file/${uriPath([cfg.bucket, key])}`;
  } catch {
    return `${cfg.publicUrl}/file/${uriPath([cfg.bucket, key])}`;
  }
}

/**
 * One-time upgrade for persisted URLs that used the pre-/file/<bucket>/ CDN shape.
 * Call during store hydration; do not use as a runtime read shim.
 */
export function upgradeLegacyCdnUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/generated/")) return url;

  const publicBase = process.env.B2_PUBLIC_URL?.replace(/\/+$/, "");
  const bucket = process.env.B2_BUCKET;
  if (!publicBase || !bucket || !url.startsWith(`${publicBase}/`)) return url;

  const suffix = url.slice(publicBase.length);
  if (suffix.startsWith(`/file/${bucket}/`)) return url;

  try {
    const basePath = new URL(publicBase).pathname;
    if (basePath && basePath !== "/" && suffix.startsWith(`${basePath}/`)) return url;
  } catch {
    /* keep url */
  }

  if (suffix.startsWith("/avatars/")) {
    return `${publicBase}/file/${bucket}${suffix}`;
  }
  return url;
}

async function uploadToB2(cfg: B2Config, key: string, image: LoadedImage): Promise<StoreResult> {
  const url = `${cfg.endpoint}/${uriPath([cfg.bucket, key])}`;
  const payloadHash = sha256Hex(image.body);
  const md5Base64 = crypto.createHash("md5").update(image.body).digest("base64");

  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const shortDate = amzDate.slice(0, 8);
  const host = new URL(cfg.endpoint).host;

  const requestHeaders: Array<[string, string]> = [
    ["cache-control", cfg.cacheControl],
    ["content-md5", md5Base64],
    ["content-type", image.contentType],
    ["x-amz-meta-sha256", payloadHash],
    ["host", host],
    ["x-amz-content-sha256", payloadHash],
    ["x-amz-date", amzDate],
  ];
  const canonical = requestHeaders
    .map(([n, v]) => [n.toLowerCase(), v.trim().replace(/\s+/g, " ")] as [string, string])
    .sort((a, b) => a[0].localeCompare(b[0]));
  const signedHeaderNames = canonical.map(([n]) => n).join(";");
  const canonicalHeaderLines = canonical.map(([n, v]) => `${n}:${v}`).join("\n");

  const credentialScope = `${shortDate}/${cfg.region}/${SERVICE}/${TERMINAL}`;
  const canonicalRequest = [
    "PUT",
    "/" + uriPath([cfg.bucket, key]),
    "",
    canonicalHeaderLines,
    "",
    signedHeaderNames,
    payloadHash,
  ].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const signature = crypto
    .createHmac("sha256", signingKey(cfg.appKey, shortDate, cfg.region))
    .update(stringToSign)
    .digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.keyId}/${credentialScope}, SignedHeaders=${signedHeaderNames}, Signature=${signature}`;

  try {
    const res = await fetch(url, {
      method: "PUT",
      headers: {
        authorization,
        "cache-control": cfg.cacheControl,
        "content-md5": md5Base64,
        "content-type": image.contentType,
        "x-amz-meta-sha256": payloadHash,
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
      },
      body: new Uint8Array(image.body),
    });
    if (!res.ok) return { ok: false, error: `b2_upload_failed_${res.status}` };
    return { ok: true, url: publicUrl(cfg, key) };
  } catch (e) {
    return { ok: false, error: `b2_upload_unavailable_${String(e)}` };
  }
}

function storeLocally(image: LoadedImage, uid: string, requestId: string): StoreResult {
  try {
    fs.mkdirSync(GENERATED_DIR, { recursive: true });
    const file = `${safeSegment(uid)}_${safeSegment(requestId)}${extensionFor(image.contentType)}`;
    fs.writeFileSync(path.join(GENERATED_DIR, file), new Uint8Array(image.body));
    return { ok: true, url: `/generated/${file}` };
  } catch (e) {
    return { ok: false, error: `local_store_failed_${String(e)}` };
  }
}

/** Persists a generated image and returns its public URL. */
export async function storeAvatarImage(source: string, uid: string, requestId: string): Promise<StoreResult> {
  const config = b2Config();

  if (config.mode === "error") {
    return { ok: false, error: `b2_config_missing:${config.missing.join(",")}` };
  }

  if (config.mode === "disabled") {
    const loaded = await loadImage(source);
    if (!loaded.ok) return { ok: false, error: loaded.error };
    return storeLocally(loaded.image, uid, requestId);
  }

  const loaded = await loadImage(source);
  if (!loaded.ok) return { ok: false, error: loaded.error };
  return uploadToB2(config.cfg, objectKey(uid, requestId, loaded.image.contentType), loaded.image);
}

export { GENERATED_DIR };
