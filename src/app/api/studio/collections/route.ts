import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { studioRateLimit } from "@/lib/api/rate-limit";
import { ensureHydrated, flushStores } from "@/lib/store";
import { browseCollections, publishCreatorCollection } from "@/lib/studio";
import { collectionToMap } from "@/lib/studio/presenter";
import { validateTitle, validateTags, sanitizeTags } from "@/lib/studio/validation";
import type { CollectionSort } from "@/lib/studio/store";
import { getUserCredits } from "@/lib/credits";

export const dynamic = "force-dynamic";

const SORTS = new Set<CollectionSort>(["newest", "marketCap", "hot", "ending"]);

export async function GET(req: Request) {
  await ensureHydrated();

  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 24), 100);
  const creatorId = url.searchParams.get("creatorId");
  const tag = url.searchParams.get("tag");
  const query = url.searchParams.get("q");
  const sortParam = url.searchParams.get("sort") ?? "newest";
  const sort = SORTS.has(sortParam as CollectionSort) ? (sortParam as CollectionSort) : "newest";

  const collections = browseCollections({
    limit,
    creatorId: creatorId ?? undefined,
    tag: tag ?? undefined,
    query: query ?? undefined,
    sort,
  });

  return NextResponse.json({ collections, sort });
}

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if (!auth.ok) return auth.response;

  const rl = studioRateLimit(auth.user.uid, "publish");
  if (!rl.ok) {
    return NextResponse.json(
      { error: rl.error, retryAfterMs: rl.retryAfterMs },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }

  await ensureHydrated();

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const avatarId = body.avatarId;
  const title = body.title;
  if (typeof avatarId !== "string" || typeof title !== "string") {
    return NextResponse.json({ error: "avatar_id_and_title_required" }, { status: 400 });
  }

  const titleErr = validateTitle(title);
  if (titleErr) return NextResponse.json({ error: titleErr }, { status: 422 });

  const tags = Array.isArray(body.tags) ? (body.tags as string[]) : [];
  const tagErr = validateTags(tags);
  if (tagErr) return NextResponse.json({ error: tagErr }, { status: 422 });

  const result = publishCreatorCollection(
    auth.user.uid,
    avatarId,
    {
      title,
      subtitle: typeof body.subtitle === "string" ? body.subtitle : undefined,
      tags: sanitizeTags(tags),
    },
    { name: auth.user.name ?? "Creator", avatar: auth.user.picture },
  );

  if (!result.ok) {
    await flushStores();
    const status =
      result.error === "avatar_not_found"
        ? 404
        : result.error === "insufficient_credits"
          ? 402
          : 422;
    return NextResponse.json({ error: result.error }, { status });
  }

  await flushStores();
  return NextResponse.json({
    collection: collectionToMap(result.value),
    creditsRemaining: getUserCredits(auth.user.uid).creditsRemaining,
  }, { status: 201 });
}
