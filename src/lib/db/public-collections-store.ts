import { getPool, dbEnabled } from "./pool";
import type { PoolClient } from "pg";
import type { PublicCollectionEntry } from "../studio/discovery";

/**
 * PostgreSQL store for public_collections (studio discovery feed).
 * Replaces the Firestore public_collections collection.
 */

const TABLE = "public_collections";
let tableReady = false;

async function ensureTable(client: PoolClient): Promise<void> {
  if (tableReady) return;
  await client.query(`
    CREATE TABLE IF NOT EXISTS ${TABLE} (
      id TEXT PRIMARY KEY,
      studio_collection_id TEXT,
      creator_id TEXT,
      creator_name TEXT,
      title TEXT,
      subtitle TEXT,
      cover_image_url TEXT,
      likes_count INTEGER DEFAULT 0,
      market_cap_credits BIGINT DEFAULT 0,
      shares_sold INTEGER DEFAULT 0,
      shares_cap INTEGER DEFAULT 0,
      payload JSONB NOT NULL,
      updated_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_${TABLE}_updated ON ${TABLE}(updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_${TABLE}_creator ON ${TABLE}(creator_id);
  `);
  tableReady = true;
}

function toPayload(entry: PublicCollectionEntry, updatedAtMs: number) {
  const members = entry.members.length > 0 ? entry.members : [entry.coverImageUrl];
  while (members.length < 2) members.push(entry.coverImageUrl);
  const createdAtMs = Number.isFinite(Date.parse(entry.createdAt))
    ? new Date(entry.createdAt).getTime()
    : updatedAtMs;

  return {
    id: entry.id,
    rootId: entry.rootId,
    studioCollectionId: entry.studioCollectionId,
    creatorId: entry.creatorId,
    creatorName: entry.creatorName,
    creatorAvatar: entry.creatorAvatar ?? "",
    creatorTier: entry.creatorTier,
    title: entry.title,
    subtitle: entry.subtitle,
    coverImageUrl: entry.coverImageUrl,
    members: members.slice(0, 24),
    memberCount: members.slice(0, 24).length,
    variantCount: Math.max(1, entry.variantCount),
    tags: entry.tags,
    likesCount: entry.likesCount,
    likedBy: entry.likedBy,
    marketCapCredits: entry.marketCapCredits,
    sharesSold: entry.sharesSold,
    sharesCap: entry.sharesCap,
    createdAt: createdAtMs,
    updatedAt: updatedAtMs,
  };
}

export async function syncPublicCollection(entry: PublicCollectionEntry): Promise<void> {
  if (!dbEnabled()) return;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    const updatedAtMs = Date.now();
    const payload = toPayload(entry, updatedAtMs);
    await client.query(
      `INSERT INTO ${TABLE} (id, studio_collection_id, creator_id, creator_name, title, subtitle, cover_image_url, likes_count, market_cap_credits, shares_sold, shares_cap, payload, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (id) DO UPDATE SET
         studio_collection_id = $2, creator_id = $3, creator_name = $4, title = $5, subtitle = $6,
         cover_image_url = $7, likes_count = $8, market_cap_credits = $9, shares_sold = $10,
         shares_cap = $11, payload = $12, updated_at = $13`,
      [
        payload.id,
        payload.studioCollectionId,
        payload.creatorId,
        payload.creatorName,
        payload.title,
        payload.subtitle,
        payload.coverImageUrl,
        payload.likesCount,
        payload.marketCapCredits,
        payload.sharesSold,
        payload.sharesCap,
        JSON.stringify(payload),
        payload.updatedAt,
      ],
    );
  } finally {
    client.release();
  }
}

export async function syncPublicCollectionLikes(
  studioCollectionId: string,
  likesCount: number,
): Promise<void> {
  if (!dbEnabled()) return;
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    await client.query(
      `UPDATE ${TABLE} SET likes_count = $1, updated_at = $2 WHERE id = $3`,
      [likesCount, Date.now(), `pub_${studioCollectionId}`],
    );
  } finally {
    client.release();
  }
}

export async function listPublicCollections(
  opts: { limit?: number; creatorId?: string } = {},
): Promise<PublicCollectionEntry[]> {
  if (!dbEnabled()) return [];
  const pool = getPool();
  const client = await pool.connect();
  try {
    await ensureTable(client);
    const limit = opts.limit ?? 24;
    let res;
    if (opts.creatorId) {
      res = await client.query(
        `SELECT payload FROM ${TABLE} WHERE creator_id = $1 ORDER BY updated_at DESC LIMIT $2`,
        [opts.creatorId, limit],
      );
    } else {
      res = await client.query(`SELECT payload FROM ${TABLE} ORDER BY updated_at DESC LIMIT $1`, [limit]);
    }
    return res.rows.map((r: Record<string, unknown>) => {
      const d = r.payload as Record<string, unknown>;
      return {
        id: String(d.id ?? ""),
        rootId: String(d.rootId ?? d.id ?? ""),
        studioCollectionId: String(d.studioCollectionId ?? ""),
        creatorId: String(d.creatorId ?? ""),
        creatorName: String(d.creatorName ?? "Creator"),
        creatorAvatar: typeof d.creatorAvatar === "string" && d.creatorAvatar ? d.creatorAvatar : null,
        creatorTier: String(d.creatorTier ?? "Creator"),
        title: String(d.title ?? ""),
        subtitle: String(d.subtitle ?? ""),
        coverImageUrl: String(d.coverImageUrl ?? ""),
        members: Array.isArray(d.members) ? (d.members as string[]) : [],
        memberCount: Number(d.memberCount ?? 0),
        variantCount: Number(d.variantCount ?? 1),
        tags: Array.isArray(d.tags) ? (d.tags as string[]) : [],
        likesCount: Number(d.likesCount ?? 0),
        likedBy: Array.isArray(d.likedBy) ? (d.likedBy as string[]) : [],
        marketCapCredits: Number(d.marketCapCredits ?? 0),
        sharesSold: Number(d.sharesSold ?? 0),
        sharesCap: Number(d.sharesCap ?? 0),
        createdAt:
          typeof d.createdAt === "number"
            ? new Date(d.createdAt as number).toISOString()
            : String(d.createdAt ?? new Date().toISOString()),
        updatedAt:
          typeof d.updatedAt === "number"
            ? new Date(d.updatedAt as number).toISOString()
            : String(d.updatedAt ?? new Date().toISOString()),
      };
    });
  } finally {
    client.release();
  }
}
