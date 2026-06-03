<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Avatar Forge

This repo is split into a Next.js frontend and an Elixir backend.

View your app in AI Studio: https://ai.studio/apps/c97bc6f2-5433-4925-81cf-c78fb451b912

## Apps

- `app/`, `components/`, `src/`, `services/storageService.ts`: Next.js frontend.
- `backend/`: Elixir/Phoenix backend for OpenRouter image generation, editing, billing, and realtime (Phoenix PubSub + Channels) on a single endpoint.

## Run Locally

**Prerequisites:** Node.js, Elixir 1.18+ / Erlang OTP 27+

1. Install frontend dependencies:

   ```sh
   npm install
   ```

2. Set backend environment variables:

   ```sh
   export OPENROUTER_API_KEY="your-openrouter-api-key"
   export FIREBASE_PROJECT_ID="shopmore-1e34b"
   export FIREBASE_API_KEY="your-firebase-web-api-key"
   export FRONTEND_ORIGIN="http://localhost:3000"
   ```

3. Start both apps:

   ```sh
   npm run dev
   ```

   This starts the Elixir backend first, waits for `GET /health`, then starts Next.js.
   `npm run dev` loads `.env` before spawning the backend so Firebase token verification and the frontend use the same project settings.
   Press `Ctrl-C` once to stop both services.

   The frontend runs at `http://localhost:3000` and calls `http://localhost:4000/api/avatar` by default.
   On start, the dev script releases any existing Next.js dev server for this repo plus stale listeners on the requested backend and frontend ports before launching services.
   On `Ctrl-C`, it stops both services and verifies those ports are closed. Set `DEV_CLEAN_PORTS=0` to disable automatic port cleanup.
   If either requested port is still busy and you did not pin it with an environment variable, the dev script picks the next free port.
   Override ports or API target with:

   ```sh
   PORT=4000 NEXT_PORT=3000 NEXT_PUBLIC_AVATAR_API_URL="http://localhost:4000/api/avatar" npm run dev
   ```

## Individual Apps

Run the backend only:

   ```sh
   npm run dev:backend
   ```

   The backend listens on `http://localhost:4000` and exposes:

   - `GET /health`
   - `POST /api/avatar` with a Firebase ID token in `Authorization: Bearer <token>`
   - `POST /api/billing/checkout` for Stripe Checkout session creation
   - `POST /api/billing/webhook` for Stripe fulfillment webhooks
   - `GET /socket` (WebSocket) for realtime Phoenix Channels

   Local Stripe webhook forwarding:

   ```sh
   stripe listen --forward-to localhost:4000/api/billing/webhook
   ```

Run the frontend only:

   ```sh
   npm run dev:frontend
   ```

   The frontend calls `http://localhost:4000/api/avatar` by default. Override it with:

   ```sh
   NEXT_PUBLIC_AVATAR_API_URL="http://localhost:4000/api/avatar" npm run dev:frontend
   ```

## Realtime (Phoenix PubSub + Channels)

Realtime updates flow from business logic through Phoenix PubSub to browser clients:

```
User action -> AvatarBackend.Avatar (context) -> AvatarBackend.Events.broadcast/3
            -> Phoenix.PubSub (AvatarBackend.PubSub) -> Phoenix Channel -> Next.js client -> UI update
```

- **Internal bus**: `AvatarBackend.Events` wraps `Phoenix.PubSub` (`subscribe/1`, `unsubscribe/1`, `broadcast/3`) and provides topic helpers (`user:{uid}`, `generation:{id}`, `project:{id}`, `dream:{id}`).
- **Socket auth**: `AvatarBackendWeb.UserSocket` verifies the Firebase ID token (passed as a connect param) with the existing verifier and stores `firebase_uid` on the socket. No second auth system, no Phoenix sessions.
- **Channels**: `UserChannel` authorizes `user:{uid}` by matching the verified uid. `ResourceChannel` authorizes `generation|project|dream` joins through `AvatarBackend.Authz`, which reads the backing Firestore document with the user's ID token so Firestore Security Rules are the gate. Unauthorized joins are rejected.
- **Domain events**: the avatar pipeline emits `generation_started`, `generation_completed`, and `generation_failed` on both the user and generation topics. (`generation_progress` is reserved for asynchronous generation.)
- **Frontend**: `src/infrastructure/realtime/socketClient.ts` is a minimal Phoenix JS client; `components/realtime/GenerationRealtime.tsx` is a tiny Client Component dropped into Server Component pages. It joins `user:{uid}`, updates local state on progress, and calls `router.refresh()` on completion/failure to revalidate server-rendered data.

Configure the client socket URL (defaults to the backend origin with a `/socket` path):

```sh
NEXT_PUBLIC_REALTIME_URL="ws://localhost:4000/socket"   # use wss:// in production
```

## Batch Orchestration

Phoenix is the **orchestration brain** for large avatar batches (a single user action may create 50–100 jobs). It does **not** generate images: Cloud Tasks owns durable execution/retries, the external worker generates, Firestore is the durable store, and Phoenix owns scheduling, concurrency, progress tracking, and realtime.

### Architecture

```
                         ┌──────────────────────── Phoenix (orchestration brain) ─────────────────────────┐
 Next.js ──POST/batches──▶ BatchController ─▶ Batches context ─▶ Store (Firestore | InMemory)              │
   │                     │        │                  │                                                     │
   │  WebSocket          │        ▼                  ▼                                                     │
   │  batch:{id}         │   Orchestrator      Scheduler (global + per-user concurrency, queue)            │
   │  user:{uid}         │   (1 per batch)           │                                                     │
   ◀── PubSub events ────┤        ▲                  └─enqueue──▶ Cloud Tasks ──HTTP──▶ external worker     │
                         │        │                                                          │             │
                         │  JobCallbackController ◀── POST /api/internal/jobs/:id/* ─────────┘ (reports)   │
                         └────────────────────────────────────────────────────────────────────────────────┘
```

1. Client `POST /api/batches` → `Batches.create_batch/2` persists a `Batch` + N `AvatarJob`s and starts an `Orchestrator`.
2. The orchestrator flips the batch to `running`, broadcasts `batch_started`, and hands all jobs to the global `Scheduler`.
3. The `Scheduler` dispatches jobs to **Cloud Tasks** up to the global and per-user concurrency limits; the rest wait in an in-memory queue.
4. Cloud Tasks invokes the **external worker** (durable, retried). The worker reports `started`/`completed`/`failed` back to `POST /api/internal/jobs/:id/*`.
5. The orchestrator updates counts, persists, broadcasts (`avatar_*`, `batch_progress`), and releases a scheduler slot — which drains the queue.
6. When all jobs reach a terminal state, it broadcasts `batch_completed`/`batch_failed` and stops.

### Domain model

- **`AvatarBackend.Batches.Batch`** — `id`, `user_id`, `status` (`pending|running|completed|failed|cancelled`), `total_jobs`, `completed_jobs`, `failed_jobs`, `cancelled_jobs`, timestamps. `progress/1` and `finished?/1` are pure functions over the counters.
- **`AvatarBackend.Batches.AvatarJob`** — `id`, `batch_id`, `user_id`, `status` (`pending|dispatched|running|completed|failed|cancelled`), `prompt`, `model`, `image_url`, `error`, `task_name`, `attempts`, timestamps.

### Context structure (business logic lives here)

- **`AvatarBackend.Batches`** — public API: `create_batch/2`, `get_batch/1`, `list_jobs/1`, `owner?/2`, `cancel_batch/2`, `report/3`.
- **`Batches.Orchestrator`** — one supervised `GenServer` per active batch (registered by id), the single source of truth for a batch's progress. Idempotent on duplicate/late callbacks; stops when finished.
- **`Batches.Scheduler`** — one global `GenServer` enforcing concurrency and dispatching to Cloud Tasks. A user at its limit never head-of-line-blocks other users.
- **`Batches.Store`** behaviour — `Store.InMemory` (dev/test) and `Store.Firestore` (prod). Phoenix keeps live scheduling state in memory; the store is the durable read model.
- **`AvatarBackend.CloudTasks`** behaviour — `CloudTasks.Inline` (dev/test) and `CloudTasks.Google` (real Cloud Tasks REST). One HTTP-target task per job, pointed at the external worker.

### Design answers

- **Concurrency** — the `Scheduler` tracks a global in-flight count and a per-user count, both configurable (`BATCH_MAX_GLOBAL_CONCURRENCY`, `BATCH_MAX_PER_USER_CONCURRENCY`). Jobs over the limit queue and dispatch as slots free up. (Cloud Tasks queue `maxConcurrentDispatches`/`maxAttempts` provide a second, durable backpressure layer.)
- **Cloud Tasks scheduling** — Phoenix decides *when* to enqueue; it never enqueues more than the limits allow. Each task carries the job id and a callback base URL; the worker reports back.
- **Retries** — owned by Cloud Tasks (queue retry config). Phoenix marks a job `failed` only on a terminal failure callback. A dispatch-time failure is reported through the same path so the batch still accounts for it.
- **Cancellation** — `cancel_batch/2` prunes pending jobs from the scheduler queue, deletes not-yet-started Cloud Tasks, frees their slots, and marks the batch `cancelled`. In-flight (running) jobs are left to finish; late callbacks are handled idempotently.
- **Progress** — `(completed + failed + cancelled) / total`, computed in the orchestrator and broadcast as `batch_progress`.
- **Failures** — aggregated as `failed_jobs` with per-job `error` persisted on the `AvatarJob`. A batch is `failed` only if every job failed; otherwise `completed` with a non-zero `failed_jobs` count.
- **Scaling** — orchestrators are cheap processes; the global cap bounds outstanding Cloud Tasks regardless of how many users submit simultaneously, and the durable queue absorbs bursts. For multi-node, run the `Scheduler` as a cluster singleton (e.g. `:global`/`Highlander`) or shard per-queue; PubSub already gossips across nodes (see Production Deployment). No Redis.

### PubSub events

Broadcast on both `batch:{batch_id}` and `user:{uid}`:

`batch_started` · `avatar_started` · `avatar_completed` · `avatar_failed` · `batch_progress` · `batch_completed` · `batch_failed` · `batch_cancelled`

### Channels (thin)

- **`BatchChannel`** (`batch:{id}`) — authorizes by direct ownership (the batch must belong to the socket's verified uid), since Phoenix owns batch data. Joined clients auto-receive the topic's events.
- **`UserChannel`** (`user:{uid}`) — a user's firehose of their own batch/job events.

### Controllers (thin)

- `POST /api/batches` → create (Firebase-authed, App Check, JSON) → `202 Accepted` with batch state.
- `GET /api/batches/:id` / `DELETE /api/batches/:id` → read / cancel (Firebase-authed, ownership-checked).
- `POST /api/internal/jobs/:id/{started,completed,failed}` → worker callbacks, authenticated by a shared secret (`WORKER_CALLBACK_SECRET`) via the `WorkerAuth` plug — **not** a user-auth system; workers only report status.

`POST /api/batches` accepts explicit jobs (`jobs` or `prompts`) and programmatic recipes under `programmatic`, `automation`, `generation`, or `generations`. `POST /api/batches/preview` accepts the same programmatic payload and returns generated samples without creating a batch or dispatching work.

```json
{
  "programmatic": {
    "defaults": {
      "model": "google/gemini-2.5-flash-image"
    },
    "recipes": [
      {
        "promptPrefix": "Studio portrait",
        "promptParts": ["{{subject}}", "{{style}}", "variant {{variant}}"],
        "variables": {
          "style": ["cinematic", "editorial"],
          "subject": ["founder", "designer"]
        },
        "exclude": [{ "style": "editorial", "subject": "founder" }],
        "include": [{ "style": "documentary", "subject": "operator" }],
        "variants": 2
      }
    ]
  }
}
```

The backend expands variable matrices into concrete `AvatarJob`s, then uses the same durable batch queue, concurrency limits, realtime progress, and cancellation flow. `{{variant}}` and `{{index}}` are generated placeholders. Variable matrices can be passed as objects for compact payloads or ordered `{ "name": "...", "values": [...] }` arrays for deterministic automation scripts.

Recipe defaults are inherited by each recipe, including `model`, `referenceImage`, prompt prefix/suffix, and shared variables. Variables normally expand as a Cartesian matrix; set `"matrixStrategy": "zip"` to pair rows across variables for campaign-style prompt rows. Use `exclude` to remove generated combinations and `include` to add curated rows; `matrix: { ...axes, include, exclude }` is also accepted.

Automation clients should send an `Idempotency-Key` header on `POST /api/batches`. Retries with the same key and same payload return the original batch response with `idempotentReplay: true`; reusing a key with a different payload returns `409`.

For no-prompt workflows, set `procedural` (or `generatePrompts: true`) and provide creative direction. The backend asks Gemini 2.5 through OpenRouter for unique final prompts, validates exact count and uniqueness, then queues them normally:

```json
{
  "programmatic": {
    "procedural": {
      "count": 6,
      "brief": "founder avatars for a polished SaaS dashboard",
      "style": "cinematic editorial realism",
      "composition": "distinct framing, camera distance, and silhouette per image",
      "flow": "calm, confident, premium product narrative"
    },
    "model": "google/gemini-2.5-flash-image"
  }
}
```

To trigger a collection from the backend locally:

```bash
# Direct Elixir (no HTTP server required)
npm run trigger:collection:backend

# HTTP (backend must be running on :4000; use local API, not galx.ai)
BATCH_API_URL=http://localhost:4000/api VERIFY_FIREBASE_SIGNATURE=false npm run trigger:collection
```

Each batch base job gets `collection_<baseJobId>`; style edits share that id and set `parentJobId` to the base job.

To create one base variant per avatar plus edited styling collections, attach `styleEdits`. Each base avatar is generated first; edit jobs wait until that base image completes, then use it as their reference image and share a `collectionId` with the base result:

```json
{
  "programmatic": {
    "procedural": {
      "count": 4,
      "brief": "distinct creator avatars for a neon editorial campaign"
    },
    "styleEdits": [
      { "id": "neon_hair", "prompt": "Change hair to bright neon green" },
      { "id": "retro_glasses", "prompt": "Add vintage neon pink 80s sunglasses" }
    ],
    "model": "google/gemini-2.5-flash-image"
  }
}
```

Collections can also expand procedurally. Use `styleEditRecipes` for deterministic edit matrices and `proceduralStyleEdits` when Gemini should invent unique styling instructions for every base avatar:

```json
{
  "programmatic": {
    "generatePrompts": true,
    "count": 3,
    "brief": "distinct creator avatars for a neon editorial campaign",
    "styleEditRecipes": [
      {
        "idTemplate": "{{finish}}_{{styleVariant}}",
        "promptTemplate": "Apply {{finish}} styling while preserving identity, face, pose, and the base composition from {{basePrompt}}",
        "variables": {
          "finish": ["chrome glow", "soft monochrome", "retro visor"]
        },
        "variants": 1
      }
    ],
    "proceduralStyleEdits": {
      "count": 2,
      "brief": "invent precise avatar styling edits with distinct wardrobe, hair, lighting, and accessory direction",
      "idPrefix": "gemini_style"
    },
    "model": "google/gemini-2.5-flash-image"
  }
}
```

For deeper per-avatar collections, use `collectionTiers` (aliases: `styleEditTiers`, `editTiers`) to combine wide tier-1 edits with chained tier-2+ edits that reference the previous tier’s styled image:

```json
{
  "programmatic": {
    "generatePrompts": true,
    "count": 3,
    "brief": "distinct creator avatars for a neon editorial campaign",
    "collectionTiers": [
      {
        "tier": 1,
        "styleEditRecipes": [
          {
            "idTemplate": "{{finish}}",
            "promptTemplate": "Apply {{finish}} styling while preserving identity from {{basePrompt}}",
            "variables": { "finish": ["neon", "monochrome", "chrome"] }
          }
        ],
        "proceduralStyleEdits": {
          "count": 2,
          "brief": "invent wardrobe and accessory edits unique to this avatar",
          "dimensions": ["wardrobe", "hair", "accessories"],
          "idPrefix": "gemini_style"
        }
      },
      {
        "tier": 2,
        "parentTier": 1,
        "proceduralStyleEdits": {
          "count": 2,
          "brief": "lighting and color-grade variations on the tier-1 styled result",
          "referenceParent": true,
          "idPrefix": "gemini_lighting"
        }
      }
    ],
    "model": "google/gemini-2.5-flash-image"
  }
}
```

Tier 1 edits attach to the base avatar. Tier 2+ edits attach to a specific tier-1 (or prior-tier) style job and use that parent image as their reference when dispatched. Each avatar still shares one `collectionId` across the full tree. Preview responses include `parentStyleId`, `tier`, and a `collectionSummary` object (`totalEdits`, `maxTier`, per-tier counts). Dispatched edit jobs expose `styleTier` for observability.

Collection guardrails (mirrored in `batchApi.ts` client validation):

- At most **8 tiers** (`BATCH_MAX_COLLECTION_TIERS`) and **50 style edits per tier per avatar** (`BATCH_MAX_EDITS_PER_TIER`) — both configurable
- Tier numbers must be **contiguous from 1** (no skipped levels, e.g. tier 1 + tier 3 without tier 2)
- `parentStyleId` references must form an **acyclic** tree (cycles and self-parent refs are rejected)
- Style edits are **topologically sorted** before job creation so parents always precede children
- Tier 2+ prompts (static and procedural) include an identity-preservation anchor suffix
- Fan-out tiers suffix child style ids with `__{parentStyleId}` when needed to keep ids unique
- Preview `collectionSummary` includes `jobsPerAvatar` / `editsPerAvatar` for dry-run budgeting

Call `GET /api/batches/limits` (or `fetchBatchLimits()` / `syncBatchLimitsFromServer()` on the client) to align UI validation with server-configured caps. Studio subscribers receive higher collection caps via `tier_batch_limits` in backend config. Preview responses may include `collectionSummary.warnings` (80%+ utilization) and `collectionSummary.budget` (remaining headroom) before dispatch; pass `warningSeverity: "critical"` or `"none"` to filter soft warnings.

Batch API errors return structured payloads: `error`, `errorCode`, and optional `details` (including effective limits for collection validation failures). The TypeScript client throws `BatchApiError` with the same fields.

Realtime batch channels forward full job payloads on `avatar_started`, `avatar_queued`, `avatar_completed`, and `avatar_failed`, including `styleTier`, `gachaTier`, `styleId`, `parentJobId`, and `collectionId`. `GET /api/batches/:id` adds live `collectionMetrics` (per-tier edit counts and completion state) for tiered collections.

Collection batches can assign gacha rarity at creation time via `rarityFeatures` on each job (or programmatic recipe) and/or `gachaTier` on individual style edits:

```json
{
  "prompt": "Studio portrait base",
  "rarityFeatures": {
    "baseTier": "ur",
    "variantTiers": ["ssr", "sr", "r"],
    "defaultVariantTier": "r",
    "byStyleId": { "neon_rim": "ssr" }
  },
  "styleEdits": [
    { "id": "neon_rim", "prompt": "Neon rim lighting" },
    { "id": "clay_texture", "prompt": "Clay material", "gachaTier": "sr" }
  ]
}
```

When omitted, the backend infers variant tiers from set size (same rules as the public collection UI). Base jobs default to `ur`.

Paid plans (`creator`, `studio`) define elevated batch caps in `Billing` and persist `batchLimits` to Firestore on Stripe fulfillment.

`GET /api/batches/schema` returns a JSON Schema (`backend/priv/schemas/batch-api.schema.json`) describing batch payloads, collection metrics, and structured errors. `GET /api/batches/openapi` exports an OpenAPI 3.1 document with the same shapes plus path definitions. Realtime `batch_progress` events include live `collectionMetrics.tierProgress` for collection-aware UIs.

Optional `webhookUrl` (HTTPS only) on batch create registers an automation callback. When a batch reaches a terminal state (`batch_completed`, `batch_failed`, `batch_cancelled`) or a collection tier fully finishes (`collection_tier_completed`), the backend POSTs a signed JSON payload to that URL. Set `BATCH_WEBHOOK_SECRET` to enable `X-Avatar-Signature` HMAC verification (`t=<unix>,v1=<hex>` over `timestamp.body`).

The backend dry-runs collection expansion math before calling the procedural prompt planner or dispatching jobs, and rejects recipes that would exceed `BATCH_MAX_JOBS_PER_BATCH`. Do not combine `collectionTiers` with top-level `styleEdits` / `styleEditRecipes` / `proceduralStyleEdits` on the same recipe object.

### Frontend

- `src/infrastructure/batchApi.ts` — `createBatch/createProgrammaticBatch/previewProgrammaticBatch/getBatch/cancelBatch`, plus `fetchBatchLimits()`, `syncBatchLimitsFromServer()`, `fetchBatchApiSchema()`, and `fetchBatchOpenApi()` for quota alignment.
- `src/ui/hooks/useBatchProgress.ts` — backfills via REST, then mirrors realtime `batch:{id}` events.
- `src/ui/hooks/collectionProgress.ts` — derives per-tier progress rows from `collectionMetrics`.
- `components/realtime/BatchProgress.tsx` — progress bar, tier breakdown, per-tier image galleries, completed/failed counts, live image grid with style labels, cancel button.

### Configuration

```sh
BATCH_MAX_GLOBAL_CONCURRENCY=100      # max jobs dispatched to Cloud Tasks at once (all users)
BATCH_MAX_PER_USER_CONCURRENCY=5      # max in-flight jobs per user
BATCH_MAX_JOBS_PER_BATCH=100          # hard cap per batch
BATCH_MAX_COLLECTION_TIERS=8          # max chained collection depth per avatar
BATCH_MAX_EDITS_PER_TIER=50           # max expanded edits per tier per avatar
BATCH_WEBHOOK_SECRET=...              # HMAC secret for batch completion webhooks
BATCH_WEBHOOK_TIMEOUT_MS=10000        # outbound webhook POST timeout
WORKER_CALLBACK_SECRET=...            # shared secret workers present to report results
AVATAR_WORKER_URL=https://worker...   # external image worker (Cloud Tasks HTTP target)
WORKER_CALLBACK_BASE_URL=https://api... # base URL workers call back (your Phoenix host)
GCP_PROJECT_ID=...                    # falls back to FIREBASE_PROJECT_ID
CLOUD_TASKS_LOCATION=us-central1
CLOUD_TASKS_QUEUE=avatar-jobs
```

In dev/test the store is in-memory and Cloud Tasks is an inline no-op (no GCP needed). In production the store is Firestore and dispatch uses real Cloud Tasks.

## Build

```sh
npm run build:backend
npm run build:frontend
```

Or build both:

```sh
npm run build
```

## Cleanup

Remove generated build and test artifacts:

```sh
npm run clean
```

## Security Model

The avatar API uses a layered trust boundary between the Next.js frontend, Elixir backend, and Firebase:

- **Frontend auth**: Firebase Auth issues ID tokens. The frontend sends `Authorization: Bearer <token>` to the backend and never writes credit balances to Firestore for signed-in users.
- **Backend verification**: The Elixir backend validates JWT claims (issuer, audience, expiry, auth session age, anonymous provider rejection, unverified email rejection) and confirms tokens with Firebase Identity Toolkit before accepting requests.
- **Credit authority**: Credits are reserved atomically in Firestore by the backend before OpenRouter generation runs. The API response returns the authoritative `creditsRemaining` balance; the frontend must not deduct credits locally.
- **Service account (production)**: Set `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_JSON` so the backend uses a Firebase service account for Firestore credit writes instead of forwarding user ID tokens. Production releases enable `strict_production_hardening` and will fail startup if the service account, API key, project ID, or explicit `FRONTEND_ORIGIN` are missing.
- **Idempotency**: The frontend sends an `Idempotency-Key` header on avatar API requests to prevent duplicate credit charges on network retries. Failed requests release the key server-side so clients can safely retry; production requires the header.
- **CORS (production)**: Browser requests must include an `Origin` header matching `FRONTEND_ORIGIN` when `require_browser_origin` is enabled.
- **Signed-in only**: Dashboard and avatar generation require Firebase Auth (no anonymous sessions), a verified email when present on the token, and a completed Firestore onboarding profile. Profile email must match the auth account; Firestore rules enforce this on create.
- **Route guards**: `useFirebaseSession` centralizes auth/profile state. Direct `/dashboard` access redirects to onboarding when no profile exists; discovery feed mutations require sign-in.
- **Storage**: Generated avatar image bytes are uploaded server-side to Backblaze B2 when `B2_ENDPOINT`, `B2_REGION`, `B2_BUCKET`, `B2_KEY_ID`, and `B2_APP_KEY` are configured. Public avatar URLs default to `https://cdn.galx.ai` unless `B2_PUBLIC_URL` overrides it. Firestore stores only the resulting CDN URL. Community metadata writes also go to Firestore; IndexedDB fallbacks were removed.
- **Idempotency replay**: Successful avatar API responses are cached server-side by `Idempotency-Key`. Retries return the same `imageUrl` and `creditsRemaining` with `idempotentReplay: true` instead of charging twice.
- **Firebase App Check**: Optional in development; enforce in production with `APP_CHECK_ENFORCE=true`, a reCAPTCHA v3 site key, and service account verification on the backend.
- **Stripe billing**: Plan upgrades and credit top-ups go through Stripe Checkout. The backend webhook updates Firestore subscription/credits via the service account — the frontend never writes tier or credit increases.
- **Legacy removed**: Deprecated reducer hook, `SaasOrchestrator`, and client-side subscription storage adapters were deleted.
- **Studio collections (parent-anchored)**: Saved avatars group by batch base + style variants using `parentId` and `collectionId` on each Firestore avatar document. The Collections dashboard (`/dashboard/collections`) builds previews from lineage rules in `src/domain/rules/CollectionLineage.ts` (`repairCollectionLineage` backfills missing ids and aligns `col-*` vs `collection_*` ids per tree), syncs members live via `collectionId` / `parentId` indexes, and supports deep links (`?collection=<rootAvatarId>`, `?focus=<avatarId>`). Forge queues deduped style edits on a selected base (`ForgeBasePicker` + `styleEdits` batch); tier caps use `getMaxStyleEditsPerBatch(maxBatchSize)`. Lineage repair batch-writes via `saveAvatars`. Run `firebase deploy --only firestore` after changing rules or indexes.
- **Discover: public collections vs community feed**: Studio trees stay private until you **Publish to Discover** from a variant collection (base + ≥1 variant). That writes a multi-avatar document to Firestore `public_collections` and surfaces it on `/discovery` at `/discovery/collection?id=<rootAvatarId>`. Legacy links `/discovery/collections/<rootAvatarId>` still work (pre-rendered demo seeds + Firebase Hosting rewrite to the collection page). Re-publishing the same tree updates the public document (members, cover, subtitle). **Publish Generated Avatar** in the inspector still posts a single image to `community_posts` only. Domain helpers live in `src/domain/rules/PublicCollection.ts`; publish state in the dashboard uses `usePublishedCollectionRoots`. Batch API / Forge runs do not auto-publish—publish explicitly from Collections.
- **Production hardening**: Set `FRONTEND_ORIGIN` to your exact frontend origin, keep `VERIFY_FIREBASE_SIGNATURE=true`, configure a Firebase service account, and deploy Firestore config with `firebase deploy --only firestore` (rules + indexes for avatar `parentId` / `collectionId` lineage).
- **Realtime / socket security**: The Phoenix endpoint validates the WebSocket `Origin` via `check_origin` (locked to `FRONTEND_ORIGIN` in production). Every socket connection re-verifies a fresh Firebase ID token, and every channel join is authorized per-topic (uid match or Firestore read), so clients cannot subscribe to data they do not own.

## Production Deployment

- **Signing secret**: Set `SECRET_KEY_BASE` (generate with `cd backend && mix phx.gen.secret`). Production startup raises if it is missing.
- **Host + origin**: Set `PHX_HOST` and `FRONTEND_ORIGIN`; the endpoint serves on `PORT` (default 4000) via Bandit and locks `check_origin` to the frontend origin. Terminate TLS at your load balancer and use `wss://` for the socket.
- **Load balancer**: Must allow WebSocket upgrades and long-lived connections; health check `GET /health`. Sticky sessions are not required for a single node.
- **Scaling**: `Phoenix.PubSub` uses the in-VM PG adapter and gossips across connected BEAM nodes — add `libcluster` to form a cluster for multi-node deployments. No Redis required.
- **Tuning**: Adjust `websocket: [timeout: ..., max_frame_size: ...]` on the socket as needed; clients reconnect automatically with a refreshed Firebase token.
