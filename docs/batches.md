# Batches API

Avatar generation runs through a **batch orchestrator**: one or more image jobs are queued, executed in-process against OpenRouter, and tracked until completion. Gacha pulls automatically create a **single-job batch** per pack open.

## Concepts

| Term | Meaning |
|------|---------|
| **Batch** | Container for one or more avatar jobs with shared metadata |
| **Job** | One prompt + optional reference image → one generated image |
| **Programmatic batch** | Recipe-driven expansion (collection tiers, edits) without hand-listing every job |
| **Reveal** | LiveView at `/batches/:id` streams job progress over PubSub |

## Architecture

```text
BatchController → Batches.create_batch / create_programmatic_batch
                → Store (InMemory dev | Firestore prod)
                → JobQueue (:queue worker pool)
                → OpenRouter image API
                → optional B2 upload for image_url
```

Gacha `Collector` GenServer watches batch lifecycle events and finalizes or releases registry entries when a pull batch completes, fails, or is cancelled.

## HTTP routes

All routes under `/api/batches` require `Authorization: Bearer <Firebase ID token>` unless noted.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/batches` | Create batch (manual job list or programmatic recipe) |
| POST | `/api/batches/preview` | Validate and expand programmatic recipe without scheduling |
| GET | `/api/batches/schema` | JSON Schema for request bodies |
| GET | `/api/batches/openapi` | OpenAPI 3.1 document |
| GET | `/api/batches/limits` | Per-user tier limits |
| GET | `/api/batches/:id` | Batch status and job results |
| DELETE | `/api/batches/:id` | Cancel a running or queued batch |

`POST /api/avatar` is a convenience single-job shortcut (also authenticated).

## Idempotency

`POST /api/batches` accepts an optional `Idempotency-Key` header. Replaying the same key returns the cached batch response (`idempotentReplay: true`). A different body with the same key returns **409**.

## Tier limits

Configured in `config.exs` and overridable per tier via `tier_batch_limits`. Defaults:

| Limit | Default | Studio tier |
|-------|---------|-------------|
| `max_jobs_per_batch` | 100 | 150 |
| `max_collection_tiers` | 8 | 12 |
| `max_edits_per_tier` | 50 | 75 |
| `max_per_user_concurrency` | 5 | — |
| `max_global_concurrency` | 100 | — |

Query current limits: `GET /api/batches/limits` with bearer token.

Subscription tier label comes from `AVATAR_SUBSCRIPTION_TIER` (default `studio`).

## Manual batch example

```sh
curl -X POST http://localhost:4000/api/batches \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "jobs": [
      {
        "prompt": "Studio portrait, soft rim light, neutral background",
        "aspectRatio": "1:1"
      }
    ]
  }'
```

Response (**202 Accepted**): batch map with `id`, `status`, `jobs`, progress fields.

## Programmatic collection batches

Use a `recipe` or `recipes` field instead of `jobs` to expand collection scripts (tiered variations, edit matrices). Preview first:

```sh
curl -X POST http://localhost:4000/api/batches/preview \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN" \
  -H "Content-Type: application/json" \
  -d @collection/recipe.json
```

**npm scripts:**

```sh
npm run trigger:collection          # POST batch via Node script
npm run test:collection             # full run (needs OPENROUTER_API_KEY)
npm run test:collection:mock        # placeholder PNGs, no API key
```

## Gacha integration

`Gacha.create_pull/1` always creates exactly one job:

- Reference image: character portrait as data URL
- Prompt: from `CollectionRecipes.recipe_to_prompt/3`
- Registry entry: `pending` until `Collector` finalizes with `image_url`

Users land on `/batches/:id` immediately after opening a pack in Forge.

## Storage and persistence

| Environment | Batch store |
|-------------|-------------|
| Dev / test | `Batches.Store.InMemory` |
| Production | `Batches.Store.Firestore` |

Generated images may upload to Backblaze B2 when `B2_*` env vars are set; otherwise URLs may be inline or transient depending on OpenRouter response handling.

## Internal job callbacks

Optional webhook-style callbacks for external workers:

```text
POST /api/internal/jobs/:id/started
POST /api/internal/jobs/:id/completed
POST /api/internal/jobs/:id/failed
```

Protected by `BATCH_WEBHOOK_SECRET` when configured. The default in-process queue does not require these.

## Configuration

| Variable | Default | Purpose |
|----------|---------|---------|
| `OPENROUTER_API_KEY` | — | Required for real generation |
| `AVATAR_SUBSCRIPTION_TIER` | `studio` | Quota tier |
| `BATCH_MAX_*` | see `config.exs` | Concurrency and size caps |
| `BATCH_WEBHOOK_SECRET` | — | Internal callback auth |
| `BATCH_WEBHOOK_TIMEOUT_MS` | `10000` | Callback HTTP timeout |
| `B2_*` | — | Optional image CDN storage |
| `GOOGLE_APPLICATION_CREDENTIALS` | — | Firestore batch store (prod) |

## Discovery

- `GET /api/batches/openapi` — machine-readable full API
- `GET /api/batches/schema` — JSON Schema for clients and validators

## Related

- [Contributing](contributing.md) — workflow and PR expectations
- [Roadmap](roadmap.md) — marketplace OpenAPI, webhooks
- [Gacha system](gacha-system.md) — pull → batch → reveal flow
- [Gacha content](gacha-content.md) — recipe JSON used in prompts
- [Authentication](authentication.md) — bearer token required
- [Development](development.md) — collection test scripts
- [Marketplace](marketplace.md) — list finished `inst_*` avatars after batch reveal
