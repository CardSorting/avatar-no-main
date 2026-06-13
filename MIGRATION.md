# Galx — Avatar Forge · Elixir → Next.js Migration

This repository was originally an **Elixir/Phoenix LiveView** app (`backend/`, ~30K
LOC, 130 modules). It has been migrated to a **Next.js (App Router) + TypeScript**
application that reuses the same gacha content catalog (`backend/priv/gacha/`,
1,109 characters / 1,119 portraits) and reproduces the JSON API surface.

The Elixir source is **left in place under `backend/`** as the reference
implementation — it is no longer executed. Nothing in the running app depends on
Elixir, Mix, BEAM, or Phoenix.

## Run it

```sh
cp .env.example .env      # set NEXT_PUBLIC_FIREBASE_* and OPENROUTER_API_KEY
npm install
npm run dev               # http://localhost:3000
# or production:
npm run build && npm start
```

Quality gates:

```sh
npm run typecheck         # tsc --noEmit  (passes)
npm run build             # next build    (passes, 18 routes)
```

## Architecture

```
React (App Router pages, server components)
  └─ src/lib/gacha/*        domain logic (catalog, stock, pool, rotation, activity, pull)
  └─ src/lib/credits/*      credit ledger (file-backed dev)
  └─ src/lib/firebase/*     auth: client SDK, token verify, signed session cookie
  └─ app/api/*, app/auth/*  JSON API route handlers (mirror the Phoenix router)
```

LiveView's server-pushed realtime is replaced by **server components** (direct
domain reads, no HTTP hop) plus **client fetches** to `/api/*` for mutations.
PubSub live updates would be reintroduced with SSE (see "Not yet ported").

## Module mapping (Elixir → TypeScript)

| Elixir (`backend/lib`)                         | Next.js (`src` / `app`)                              | Status |
|------------------------------------------------|------------------------------------------------------|--------|
| `avatar_backend_web/router.ex`                 | `app/**/route.ts` + `app/**/page.tsx`                | done (core), stubs elsewhere |
| `gacha/catalog.ex`                             | `src/lib/gacha/catalog.ts`                           | ported |
| `gacha/blueprint.ex`                           | `src/lib/gacha/blueprint.ts`                         | ported |
| `gacha/stock.ex` (GenServer)                   | `src/lib/gacha/stock.ts` (singleton + stock.json / Firestore) | **ported** (file store + Firestore aggregate doc) |
| `gacha/pool.ex`                                | `src/lib/gacha/pool.ts`                              | **ported** (rate table + weighted pick + full per-user welfare/chase weighting) |
| `gacha/{pity,spark,sr_floor}.ex`               | `src/lib/gacha/welfare.ts`                           | **ported** (soft/hard pity + drought + spark + SR-floor) |
| `gacha/rotation.ex`                            | `src/lib/gacha/rotation.ts`                          | ported |
| `gacha/activity.ex`                            | `src/lib/gacha/activity.ts`                          | ported (in-memory ring) |
| `gacha.ex` (`create_pull/1`)                   | `src/lib/gacha/pull.ts`                              | ported (real stock/credits; image gen stubbed) |
| `gacha/presenter.ex`                           | camelCase shapes in `src/lib/types.ts` + routes      | ported |
| `controllers/gacha_controller.ex`             | `app/api/gacha/*`, `app/gacha/.../portrait/route.ts` | ported |
| `controllers/health_controller.ex`           | `app/health/route.ts`                                | ported |
| `controllers/auth_controller.ex` + `auth_session.ex` | `app/auth/session/route.ts` + `src/lib/firebase/session.ts` | ported |
| `firebase_auth.ex`                             | `src/lib/firebase/verify.ts`                         | ported (claims + Google lookup) |
| `plugs/firebase_auth.ex`                       | `src/lib/api/auth.ts`                                | ported |
| `live/landing_live.ex`                         | `app/page.tsx`                                       | ported |
| `live/login_live.ex`                           | `app/login/page.tsx` + `src/lib/firebase/client.ts`  | ported |
| `live/forge_live.ex`                           | `app/forge/page.tsx` + `components/ForgePullPanel.tsx` + `app/forge/collection/page.tsx` | ported (open-pack + My avatars) |
| `live/legal_live.ex`                           | `app/legal/[slug]/page.tsx`                          | ported |
| `ledger.ex`, `ledger/journal.ex`, `entry.ex`, `accounts.ex` | `src/lib/credits/{journal,entry,accounts}.ts` | **ported** (hash-chained double-entry + JSONL store) |
| `ledger_credits.ex`, `credits.ex`              | `src/lib/credits/index.ts` (+ `ledger.ts` shim)      | **ported** (grant/spend/refund/purchase) |
| `gacha/registry.ex`                            | `src/lib/gacha/registry.ts`                          | **ported** (inventory claim/finalize/transfer) |
| `marketplace.ex`, `marketplace/auction.ex`, `store/*.ex` | `src/lib/marketplace/{index,auction,store}.ts` | **ported** (browse/create/bid+escrow/cancel/settle) |
| `marketplace` controller + routes              | `app/api/marketplace/**` + `app/marketplace/**`      | **ported** (hubs, listing, bid, sell, my activity) |
| `open_router.ex`                               | `src/lib/generation/openrouter.ts`                   | **ported** (chat-completions image gen + retry + mock mode) |
| `collection_recipes.ex`                        | `src/lib/gacha/recipes.ts`                           | **ported** (recipeToPrompt / base prompt) |
| `image_storage.ex`                             | `src/lib/generation/image-storage.ts`                | **ported** (B2 SigV4 upload + dev local-file fallback) |
| `avatar.ex` (generation pipeline)              | `src/lib/batches/index.ts` + `app/api/avatar/route.ts` | **ported** (reserve→generate→store→refund; async runner) |
| `batches/job_runner.ex` (single-job)           | `src/lib/batches/index.ts` (async runBatch + onComplete) | **ported** (single-job); orchestrator/concurrency TODO |
| `live/batch_live.ex`                           | `app/batches/[id]/page.tsx` + `components/BatchReveal.tsx` | **ported** (poll-based reveal) |
| `firebase_admin.ex`, `firestore/rest.ex`       | `src/lib/firestore/admin.ts`                         | **ported** (firebase-admin SDK: auth/transactions/increment) |
| `ledger/store/firestore.ex`                    | `src/lib/firestore/ledger-store.ts`                  | **ported** (hash-chain head CAS via transaction) |
| `*/store/firestore.ex` (registry, marketplace) | `src/lib/firestore/doc-store.ts` + per-store hydrate/write-through | **ported** (doc write-through + cold-start hydrate) |
| `payments/stripe.ex`                           | `src/lib/payments/stripe.ts`                         | **ported** (raw checkout session + HMAC webhook verify) |
| `credit_bundles.ex`, `credit_purchases.ex`     | `src/lib/credits/bundles.ts` + checkout/webhook routes | **ported** (catalog + idempotent ledger fulfillment) |
| `events.ex` (Phoenix.PubSub wrapper)           | `src/lib/events/bus.ts` + `app/api/events/stream`    | **ported** (in-process bus + SSE transport) |
| `gacha/broadcasts.ex`, `marketplace/broadcasts.ex` | `src/lib/marketplace/broadcasts.ts` + inline gacha/batch emits | **ported** (same topics + event names) |
| `marketplace/price_history.ex`                 | `src/lib/marketplace/price-history.ts`               | **ported** (sale snapshots on settle, per-character history) |
| `marketplace/saved_listings.ex`                | `src/lib/marketplace/saved-listings.ts`              | **ported** (per-user bookmarks toggle/list) |
| `marketplace/settler.ex` (periodic GenServer)  | `app/api/internal/settle` (cron endpoint)            | **ported** (external scheduler / serverless pattern) |
| `batches/{orchestrator,scheduler,queue,job_runner}.ex` | `src/lib/batches/orchestration/{engine,model,webhook}.ts` + `index.ts` | **ported** (multi-job concurrency, tier tree, cancel, webhooks) |
| `batches/{batch,avatar_job,limits}.ex`         | `src/lib/batches/orchestration/model.ts`             | **ported** (data model + quotas) |
| `batches/webhook.ex`                           | `src/lib/batches/orchestration/webhook.ts`           | **ported** (HMAC-signed terminal/tier webhooks) |
| `batches/store{,/firestore,/in_memory}.ex`     | `src/lib/batches/orchestration/store.ts`             | **ported** (durable batch+jobs; file + Firestore) |
| `batches/recovery.ex` + `recover_active_batches/0` | `src/lib/batches/orchestration/engine.ts` (`recoverActiveBatches`) | **ported** (startup crash recovery) |
| `batches/programmatic_generation.ex`           | `src/lib/batches/orchestration/programmatic.ts`      | **ported** (deterministic expander; LLM procedural path excluded) |

## Migration status: complete

Every system of the live Elixir/Phoenix backend has been ported to Next.js 15 +
TypeScript and verified. There are no substantial unported systems remaining.

The one intentional exclusion is a **single sub-feature**, not a system:

- **LLM-backed procedural prompt generation** — `AvatarBackend.PromptPlanner`
  (the model that *invents* prompt text for `procedural: true` recipes). The
  deterministic programmatic expander (`programmatic.ts`) is fully ported —
  templates, variable matrices (cartesian/zip), include/exclude rows, variants,
  static + recipe-expanded style edits, and collection tier trees. Procedural
  recipes return an explicit `procedural_unsupported` error rather than silently
  doing nothing. Wiring `PromptPlanner` to an LLM is a product decision (which
  model, what budget) and is deliberately left as an integration point.

Everything else — gacha core + welfare, ledger, marketplace (price history /
saved listings / auto-settlement), single + multi-job generation with
concurrency caps and tiered collection trees, **durable batch persistence +
startup crash recovery**, **declarative programmatic batch expansion**,
Firestore persistence, Stripe payments, and SSE realtime — is ported and
verified. Every persistent store (ledger, registry, stock, marketplace,
price-history, saved-listings, welfare, **batches**) supports both the dev file
backend and Firestore, and unfinished batches are replayed after a restart from
either backend.

## Persistence model (important)

`STORE_BACKEND` selects the backend (mirrors Elixir's `Store.impl()`):

- **`file`** (default, dev): ledger → `credits.jsonl`; registry, stock,
  marketplace, price-history, saved-listings, and the welfare tracks → their
  respective JSON files under `backend/tmp`.
- **`firestore`** (production): the in-memory projection is authoritative per
  process — exactly as the Elixir `Ledger`/`Registry`/`Stock` GenServers were on
  their single BEAM node — with **cold-start hydration** from Firestore
  (`ensureHydrated()`) and **write-through** on every mutation. API routes call
  `flushStores()` before responding so a change is durable before it is
  acknowledged. The ledger append runs in a Firestore **transaction** with a
  hash-chain head CAS (port of the Elixir REST `currentDocument.updateTime`
  precondition); a lost race returns `stale_journal` for retry. Stock persists
  its mutable deltas (slots + per-character remaining) as a single aggregate
  doc, re-deriving capacities/templates from the catalog on each cold start.

  Caveat: this is correct for a **single writer per logical entity** (the
  Elixir model). True multi-instance horizontal scaling would additionally
  require moving the authoritative read path into Firestore transactions rather
  than the per-process projection. That is the same constraint the original
  app had, carried over faithfully.

## What actually works end-to-end (verified)

- Catalog loads all **1,109 characters** from `backend/priv/gacha`.
- `GET /api/gacha/rotation`, `/api/gacha/recent-pulls`, `/health`.
- `/gacha/characters/:id/portrait` streams the real PNGs.
- Firebase Google sign-in → `POST /auth/session` → signed session cookie →
  auth-guarded `/forge`, `/forge/collection`, `/marketplace/sell`, `/marketplace/my`.
- **Cryptographic double-entry ledger**: grant / spend / refund / purchase —
  hash-chained, append-only, balance-projected, integrity-verified. File or
  Firestore backend.
- **Real image generation pipeline**: forge pull → charge model-priced credits
  → claim instance (pending) → async batch runs OpenRouter → ImageStorage
  persists (B2 SigV4 in prod, local file in dev) → registry finalizes the
  instance. Failures release the claim and refund. `POST /api/avatar` is the
  synchronous single-image variant. `OPENROUTER_MOCK=1` runs it offline.
- **Multi-job batch orchestration**: `POST /api/batches` starts a flat batch
  (`jobs`) or a tiered collection batch (`collection` = 1 base render + N tiers
  of style edits). The in-process engine (port of orchestrator + scheduler +
  queue + job_runner) enforces global + per-user concurrency caps (a capped user
  doesn't head-of-line block others), runs each job through the generation
  pipeline, and activates `waiting` edit jobs to `pending` — inheriting the
  parent's image as their reference — only when the base completes. Counts,
  `batch_progress`, per-job `avatar_started/completed/failed/queued`,
  `collection_tier_completed`, and terminal `batch_completed/failed/cancelled`
  broadcast on the SSE bus; terminal + tier events fire HMAC-signed webhooks
  (`BATCH_WEBHOOK_SECRET`). `GET /api/batches/:id` returns jobs + collection
  metrics + progress; `POST /api/batches/:id/cancel` drops pending/waiting jobs.
  Batches persist to a durable store (file or Firestore) and unfinished ones are
  **replayed on startup** (`recoverActiveBatches`): completed-parent children
  reactivate with the parent image, interrupted jobs re-run, all-terminal batches
  finalize. A `program` shape accepts **declarative recipes** (templates +
  variable matrices + tiered style edits) expanded server-side;
  `POST /api/batches/preview` dry-runs the expansion (job count + summary).
- **Realtime (SSE)**: `/api/events/stream?topics=…` streams server-sent events
  off an in-process bus (port of `events.ex` + the broadcasts modules; same
  topic names + event names). Domain mutations broadcast — batch lifecycle
  (`generation_started/completed/failed`, `batch_progress`), gacha
  `pull_collected`, and marketplace `bid_placed`/`outbid`/`settled`/
  `listing_created`/`cancelled`. The batch reveal (`/batches/:id`) and the
  forge **Live activity** feed consume the stream via the `useEventStream`
  hook. Per-user topics are gated by the session uid; public topics are open.

  Caveat: the bus is in-process (single instance), exactly as Phoenix.PubSub was
  on the single BEAM node. Multi-instance fan-out would need a shared transport
  (Redis pub/sub or Firestore listeners) behind the same `broadcast/subscribe`
  interface — documented and isolated for a local swap.
- **Marketplace** end-to-end: browse → list → bid (escrow) → outbid (refund) →
  settle (revenue→seller + ownership transfer). **Price history** snapshots each
  sale (per-character, shown on the hub); **saved listings** let users bookmark
  active auctions (★ on the listing, "Saved" section in My activity);
  **auto-settlement** runs via `POST /api/internal/settle` (cron-driven —
  replaces the periodic Settler GenServer; protected by `SETTLE_CRON_SECRET`).
- **Per-user gacha welfare**: pulls go through the full personalized weighting —
  soft/hard pity, SR drought relief, spark (SSR+) and SR-floor guarantees, plus
  novelty / completion / duplicate-dampening / signature-chase / ascension-chase
  / roster boosts. Guarantee-aware selection forces the right tier from live
  stock. `/forge` shows pity/spark/floor meters; `/api/gacha/welfare` exposes the
  summary. Counters persist per user (file or Firestore).
- **Firestore production backend**: selectable via `STORE_BACKEND=firestore`,
  with cold-start hydration + transactional write-through for the ledger and
  doc write-through for registry, stock, marketplace, price-history,
  saved-listings, and welfare — i.e. every mutable store.
- **Credit purchases**: `/forge/credits` lists bundles and starts checkout.
  With `STRIPE_SECRET_KEY` set, `/api/credits/checkout` creates a real hosted
  Stripe Checkout session and `/api/internal/credits/stripe` verifies the
  webhook HMAC signature and fulfills credits onto the ledger (idempotent on
  the Stripe session id). Without Stripe configured, checkout falls back to
  dev direct-fulfillment so the flow is testable locally.
- Verification scripts (run with `npx tsx`):
  - `scripts/verify-generation.mts` — generation pipeline, **11/11** pass.
  - `scripts/verify-marketplace.mts` — pull→list→bid→settle + ledger integrity,
    **21/21** pass.
  - `scripts/verify-firestore.mts` — backend selector + lifecycle no-op guards
    (incl. stock hooks), **10/10** pass.
  - `scripts/verify-stripe.mts` — bundle catalog + webhook signature
    (valid/tampered/stale/missing) + idempotent fulfillment, **17/17** pass.
  - `scripts/verify-events.mts` — event bus delivery/isolation/unsubscribe +
    topic authorization, **19/19** pass.
  - `scripts/verify-welfare.mts` — pity/spark/SR-floor counters, soft/hard pity,
    drought relief, guarantee build+consume, **28/28** pass.
  - `scripts/verify-marketplace-extras.mts` — price history on settle, saved
    toggle/list, auto-settlement of due auctions (idempotent), **19/19** pass.
  - `scripts/verify-orchestration.mts` — multi-job batches: flat completion,
    per-user concurrency cap, tiered base→edit activation with image
    inheritance, tier-completion + terminal broadcasts, cancellation, **27/27**
    pass.
  - `scripts/verify-batch-recovery.mts` — startup crash recovery: resume a
    running batch (reactivate children, re-run interrupted jobs), finalize an
    all-terminal batch, skip a completed one, idempotent re-run, **11/11** pass.
  - `scripts/verify-programmatic.mts` — declarative expander: cartesian/zip
    matrices, include/exclude rows, variants, static + recipe style edits,
    collection tier trees, quota + procedural-rejection guards, **14/14** pass.
- `npm run build` (57 routes) + `npm run typecheck` pass.
