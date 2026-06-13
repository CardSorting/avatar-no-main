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
| `gacha/stock.ex` (GenServer)                   | `src/lib/gacha/stock.ts` (singleton + stock.json)    | ported (dev file store) |
| `gacha/pool.ex`                                | `src/lib/gacha/pool.ts`                              | ported (rate table + weighted pick; per-user pity/spark boosts = TODO) |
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
| `payments/stripe.ex`, `credit_purchases.ex`    | `app/api/credits/{bundles,checkout}/route.ts`        | **partial** (dev fulfillment via ledger; Stripe TODO) |
| `batches/{orchestrator,scheduler,recovery,webhook,limits}.ex` | —                                     | **not yet ported** (multi-job concurrency/recovery) |
| `marketplace/price_history.ex`, `saved_listings.ex` | —                                               | **not yet ported** |

## Not yet ported (clearly marked TODOs in source)

The remaining high-effort systems. Each stub file documents the exact Elixir
modules to follow and the recommended order:

1. **Stripe checkout** — `app/api/credits/checkout/route.ts` fulfills purchases
   directly through the ledger in dev (no `STRIPE_SECRET_KEY`); production needs
   a real Checkout session + webhook signature verification
   (`payments/stripe.ex`, `credit_purchases.ex`).
2. **Multi-job batch orchestration** — `batches/{orchestrator,scheduler,
   recovery,webhook,limits}.ex` (per-user/global concurrency, retry, recovery,
   collection batches, webhooks). The single-job forge path is ported; the
   collection-batch automation is not.
3. **Realtime** — replace LiveView PubSub (`gacha:*`, `marketplace:*`,
   `batch:*`) with SSE. The batch reveal currently polls `/api/batches/:id`.
4. **Per-user gacha welfare** — pity / spark / SR-floor weighting in
   `pool.ts` currently resolves to anonymous odds (multiplier 1.0). Follow
   `gacha/{pity,spark,sr_floor}.ex`.
5. **Price history + saved listings** — `marketplace/price_history.ex`,
   `saved_listings.ex` (sale snapshots, bookmarks). Not yet ported.
6. **Auto-settlement scheduler** — `settleDueAuctions()` exists in
   `src/lib/marketplace/index.ts` but is not yet invoked on a timer.
7. **Gacha stock Firestore store** — the ledger, registry, and marketplace
   persist to Firestore; gacha *stock* (`stock.ts`) is still file-backed only.
   Port it to Firestore the same way for multi-instance correctness.

## Persistence model (important)

`STORE_BACKEND` selects the backend (mirrors Elixir's `Store.impl()`):

- **`file`** (default, dev): ledger → `credits.jsonl`, registry →
  `registry.json`, marketplace → `marketplace.json` under `backend/tmp`.
- **`firestore`** (production): the in-memory projection is authoritative per
  process — exactly as the Elixir `Ledger`/`Registry` GenServers were on their
  single BEAM node — with **cold-start hydration** from Firestore
  (`ensureHydrated()`) and **write-through** on every mutation. API routes call
  `flushStores()` before responding so a change is durable before it is
  acknowledged. The ledger append runs in a Firestore **transaction** with a
  hash-chain head CAS (port of the Elixir REST `currentDocument.updateTime`
  precondition); a lost race returns `stale_journal` for retry.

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
- **Batch reveal** (`/batches/:id`) polls until the job completes.
- **Marketplace** end-to-end: browse → list → bid (escrow) → outbid (refund) →
  settle (revenue→seller + ownership transfer).
- **Firestore production backend**: selectable via `STORE_BACKEND=firestore`,
  with cold-start hydration + transactional write-through for the ledger and
  doc write-through for registry/marketplace.
- Verification scripts (run with `npx tsx`):
  - `scripts/verify-generation.mts` — generation pipeline, **11/11** pass.
  - `scripts/verify-marketplace.mts` — pull→list→bid→settle + ledger integrity,
    **21/21** pass.
  - `scripts/verify-firestore.mts` — backend selector + lifecycle no-op guards,
    **8/8** pass.
- `npm run build` (42 routes) + `npm run typecheck` pass.
