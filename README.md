# Galx — Avatar Forge

Prompt-led avatar generation with sealed-case gacha pulls, Firebase authentication, SSE updates, and a character-centric auction marketplace. The app is now a Next.js App Router + TypeScript codebase.

## Quick Start

```sh
cp .env.example .env
# Set OPENROUTER_API_KEY and NEXT_PUBLIC_FIREBASE_* in .env
npm install
npm run dev
```

Open `http://localhost:3000`. See [docs/development.md](docs/development.md) for setup, testing, and troubleshooting.

## Surfaces

| Surface | URL | Description |
|---------|-----|-------------|
| Landing | `/` | Persona grid, featured gacha banner teaser, live pull feed |
| Login | `/login` | Firebase sign-in |
| Forge | `/forge` | Open packs from the featured rotation |
| Credits | `/forge/credits` | Credit bundles and checkout |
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
| `NEXT_PUBLIC_FIREBASE_*` | — | Firebase browser client config |
| `FIREBASE_PROJECT_ID` | falls back to public project id | Server-side Firebase |
| `SECRET_KEY_BASE` | dev fallback | HMAC signing secret for browser session cookie |
| `STORE_BACKEND` | `file` | `file` or `firestore` |
| `GACHA_DATA_DIR` | `.tmp/gacha` | Registry, stock, watchlist, marketplace local data |
| `LEDGER_DATA_DIR` | `.tmp/ledger` | Dev credits ledger |
| `GENERATED_DIR` | `.tmp/generated` | Dev generated-image storage |
| `B2_*` | — | Optional Backblaze B2 image storage |

## Docs

| Guide | Description |
|-------|-------------|
| [docs/README.md](docs/README.md) | Documentation hub and API map |
| [docs/development.md](docs/development.md) | Local dev, scripts, verification, data reset |
| [docs/authentication.md](docs/authentication.md) | Firebase browser + API auth |
| [docs/gacha-system.md](docs/gacha-system.md) | Rotation, booster cases, pulls, realtime |
| [docs/gacha-content.md](docs/gacha-content.md) | Adding characters, variations, portraits |
| [docs/batches.md](docs/batches.md) | Batch API, collections, limits |
| [docs/marketplace.md](docs/marketplace.md) | Marketplace UX, auctions, bids, credits |
| [docs/marketplace-api.md](docs/marketplace-api.md) | Marketplace JSON API reference |
| [docs/production.md](docs/production.md) | Production deploy and Firestore |
| [docs/contributing.md](docs/contributing.md) | Contribution workflow |

## Production

```sh
npm run build
npm run start
```

For Cloud Run + Firebase rules deployment:

```sh
npm run deploy:firebase
```

See [docs/production.md](docs/production.md) for required environment variables and Firestore notes.
