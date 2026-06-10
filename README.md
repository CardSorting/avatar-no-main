# Avatar Forge

Headless single-user avatar generation API. Elixir/Phoenix backend with OpenRouter image generation and batch orchestration. No frontend — interact via HTTP or the included scripts.

## Prerequisites

- Elixir 1.18+ / Erlang OTP 27+
- Node.js (optional, for `npm run dev` and trigger scripts)

## Setup

1. Copy environment variables:

   ```sh
   cp .env.example .env
   ```

2. Set at minimum:

   ```sh
   AVATAR_API_KEY=your-long-random-secret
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

## API

All authenticated routes require `Authorization: Bearer <AVATAR_API_KEY>`.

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
  -H "Authorization: Bearer $AVATAR_API_KEY" \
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

## Batch orchestration

Phoenix orchestrates large avatar batches. In development, jobs run inline with an in-memory store. In production, configure Firestore persistence and Google Cloud Tasks.

See `backend/priv/schemas/batch-api.schema.json` and `GET /api/batches/openapi` for the full batch API.

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `AVATAR_API_KEY` | — | API authentication secret (required) |
| `AVATAR_USER_ID` | `local` | Single-user identity for batches and credits |
| `AVATAR_SUBSCRIPTION_TIER` | `studio` | Batch quota tier |
| `OPENROUTER_API_KEY` | — | OpenRouter API key (required for generation) |
| `PORT` | `4000` | HTTP listen port |
| `B2_*` | — | Backblaze B2 storage for generated images |

Worker callbacks use `POST /api/internal/jobs/:id/{started,completed,failed}` with `Authorization: Bearer $WORKER_CALLBACK_SECRET`.

## Build and test

```sh
npm run build
cd backend && mix test
npm run clean
```

## Production

Set `MIX_ENV=prod` and configure:

- `SECRET_KEY_BASE` (generate with `cd backend && mix phx.gen.secret`)
- `AVATAR_API_KEY`, `OPENROUTER_API_KEY`
- `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_JSON` for Firestore batch store
- `AVATAR_WORKER_URL`, `WORKER_CALLBACK_BASE_URL`, `WORKER_CALLBACK_SECRET` for Cloud Tasks
