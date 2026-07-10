# GALX

Prompt-led avatar generation with sealed-case gacha pulls, first-party accounts (Auth.js), SSE updates, and a character-centric auction marketplace. The app is a Next.js App Router + TypeScript codebase backed by PostgreSQL in production and local JSON stores in development.

## Quick Start

```sh
cp .env.example .env
# Set OPENROUTER_API_KEY and a stable AUTH_SECRET in .env
npm install
npm run dev
```

Open `http://localhost:3000`. See [docs/development.md](docs/development.md) for setup, testing, and troubleshooting.

## Surfaces

| Surface | URL | Description |
|---------|-----|-------------|
| Landing | `/` | Persona grid, featured gacha banner teaser, live pull feed |
| Account access | `/login` | Email/password sign-in and registration |
| Account settings | `/account` | Profile, email, password, and deletion |
| Forge | `/forge` | Open packs from the featured rotation |
| Credits | `/forge/credits` | Free timed credit refills and wallet status |
| My avatars | `/forge/collection` | Generating, owned, and listed avatars |
| Marketplace | `/marketplace` | Browse, bid, sell, and track marketplace activity |
| Character hub | `/marketplace/characters/:id` | Active listings and price history |
| My activity | `/marketplace/my` | Listings, bids, purchases, sales, saved |
| Sell | `/marketplace/sell` | List an owned avatar |
| Reveal | `/batches/:id` | Live batch generation progress |

## Content And Runtime Data

- Gacha catalog: `collection/gacha/`
- Local runtime data: `.tmp/gacha/`
- Local credit ledger: `.tmp/ledger/`
- Local generated images: `.tmp/generated/`

The old Elixir/Phoenix backend has been removed. The catalog was preserved under `collection/gacha`, and all runtime defaults now use `.tmp`.

## Useful Commands

```sh
npm run dev
npm run typecheck
npm run build
npm run trigger:collection
npm run sync:gacha
```

Additional verification scripts live under `scripts/verify-*.mts` and can be run with `npx tsx`.

## Key Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENROUTER_API_KEY` | — | Required for real image generation |
| `AUTH_SECRET` | — | Auth.js JWT session encryption secret |
| `STORE_BACKEND` | `file` | `file` or `postgres` |
| `DATABASE_URL` | — | PostgreSQL connection string (when `STORE_BACKEND=postgres`) |
| `SECRET_KEY_BASE` | dev fallback | HMAC signing secret for legacy session cookie |
| `GACHA_DATA_DIR` | `.tmp/gacha` | Registry, stock, watchlist, marketplace local data |
| `LEDGER_DATA_DIR` | `.tmp/ledger` | Dev credits ledger |
| `INITIAL_CREDITS` | `30` | Welcome credits granted on first wallet use |
| `DRIP_AMOUNT` | `20` | Credits granted by an available refill |
| `DRIP_CAP` | `50` | Balance ceiling for free refill claims |
| `DRIP_INTERVAL_SECONDS` | `18000` | Seconds between refill claims |
| `GENERATED_DIR` | `.tmp/generated` | Dev generated-image storage |
| `B2_*` | — | Optional Backblaze B2 image storage |

## Deployment

The app deploys to **Azure Container Apps** via Docker. See `Dockerfile` and `scripts/deploy-azure.sh`.

```sh
# Build and deploy
bash scripts/deploy-azure.sh
```

Production uses `STORE_BACKEND=postgres` with **Azure Database for PostgreSQL — Flexible Server**. Tables are created lazily on first use.

## Docs

| Guide | Description |
|-------|-------------|
| [docs/README.md](docs/README.md) | Documentation hub and API map |
| [docs/development.md](docs/development.md) | Local dev, scripts, verification, data reset |
| [docs/gacha-system.md](docs/gacha-system.md) | Rotation, booster cases, pulls, realtime |
| [docs/gacha-content.md](docs/gacha-content.md) | Adding characters, variations, portraits |
| [docs/batches.md](docs/batches.md) | Batch API, collections, limits |
| [docs/marketplace.md](docs/marketplace.md) | Marketplace UX, auctions, bids, credits |
| [docs/marketplace-api.md](docs/marketplace-api.md) | Marketplace JSON API reference |
| [docs/production.md](docs/production.md) | Production deploy and PostgreSQL |
| [docs/contributing.md](docs/contributing.md) | Contribution workflow |
