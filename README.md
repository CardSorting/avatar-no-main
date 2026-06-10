# Avatar Forge

Single-user local avatar generation. Elixir/Phoenix backend with OpenRouter image generation, batch orchestration, and a built-in LiveView UI. No authentication — bind locally and use the web UI or HTTP API directly.

## Prerequisites

- Elixir 1.18+ / Erlang OTP 27+
- Node.js (optional, for `npm run dev` and trigger scripts)

## Setup

1. Copy environment variables:

   ```sh
   cp .env.example .env
   ```

2. Set your OpenRouter key:

   ```sh
   OPENROUTER_API_KEY=your-openrouter-api-key
   ```

3. Start the API:

   ```sh
   npm run dev
   ```

   Or directly:

   ```sh
   cd backend && mix run --no-halt
   ```

   The server listens on `http://localhost:4000` by default.

## LiveView UI

Open `http://localhost:4000` in a browser:

- **Gacha pull** — rolls one random character reference + one random style recipe (equal odds, no rarity tiers)
- **Reveal page** — watch the pull generate live with a display name like `Cipher Nine — Neon Arcade Runner` (not the raw prompt)

Gacha content is split for scale:

- `backend/priv/gacha/index.json` — model, categories, and the shared variation library (8+ styles)
- `backend/priv/gacha/characters/<category>/*.json` — one manifest per base character
- `backend/priv/gacha/media/` — character reference images

Each base character inherits all index variations by default (minimum 8 per base). A pull claims one `(character, variation)` pair globally — the same character can still drop under a different variation for another user. Override a character's pool with `variationIds` or inline `variations` in its manifest. Claims persist in `backend/tmp/gacha/registry.json` (override with `GACHA_DATA_DIR`).

## API

No authentication required. All requests run as `AVATAR_USER_ID` (default `local`).

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/api/avatar` | Generate or edit a single avatar |
| POST | `/api/batches` | Create a batch of avatar jobs |
| POST | `/api/batches/preview` | Preview programmatic batch expansion |
| GET | `/api/batches/:id` | Get batch status and jobs |
| DELETE | `/api/batches/:id` | Cancel a batch |
| GET | `/api/batches/limits` | Get orchestration limits |
| GET | `/api/batches/schema` | JSON Schema for batch payloads |
| GET | `/api/batches/openapi` | OpenAPI 3.1 document |

### Single avatar

```sh
curl -X POST http://localhost:4000/api/avatar \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Studio portrait, cinematic lighting"}'
```

### Collection batch

```sh
npm run trigger:collection
```

Or without HTTP (direct Elixir):

```sh
npm run trigger:collection:backend
```

### Collection test (writes to `collection/`)

Runs a full base + style-edit batch, waits for the local queue, and saves `manifest.json` plus images:

```sh
# requires OPENROUTER_API_KEY in .env
npm run test:collection

# mock mode (no API key — 1×1 placeholder PNGs)
npm run test:collection:mock
```

Output lands in `collection/` with one unique batch per run (`manifest.json` records `batchId` and `collectionId`).

## Batch orchestration

Phoenix orchestrates large avatar batches. Dispatched jobs run through a local `:queue`-backed `JobQueue` that calls OpenRouter in-process. In production, set `MIX_ENV=prod` to persist batch state to Firestore.

See `backend/priv/schemas/batch-api.schema.json` and `GET /api/batches/openapi` for the full batch API.

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENROUTER_API_KEY` | — | OpenRouter API key (required for generation) |
| `AVATAR_USER_ID` | `local` | Single-user identity for batches and credits |
| `AVATAR_SUBSCRIPTION_TIER` | `studio` | Batch quota tier label |
| `PORT` | `4000` | HTTP listen port |
| `B2_*` | — | Backblaze B2 storage for generated images |

Jobs run automatically via the local queue. Manual worker callbacks are still available at `POST /api/internal/jobs/:id/{started,completed,failed}` if needed.

## Build and test

```sh
npm run build
cd backend && mix test
npm run clean
```

## Production

Set `MIX_ENV=prod` and configure:

- `SECRET_KEY_BASE` (generate with `cd backend && mix phx.gen.secret`)
- `OPENROUTER_API_KEY`
- `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_JSON` for Firestore batch store (optional)

Bind to localhost or protect the API at the network layer — there is no built-in authentication.
