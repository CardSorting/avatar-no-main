# Galx — Avatar Forge

Prompt-led avatar generation with sealed-case gacha pulls, Firebase authentication, and a character-centric auction marketplace. Built with Elixir/Phoenix LiveView and OpenRouter image generation.

## Quick start

```sh
cp .env.example .env
# Set OPENROUTER_API_KEY and NEXT_PUBLIC_FIREBASE_* in .env
npm run dev
```

Open `http://localhost:4000`. See [docs/development.md](docs/development.md) for full setup, testing, and troubleshooting.

## What you get

| Surface | URL | Description |
|---------|-----|-------------|
| **Landing** | `/` | Persona grid, featured gacha banner teaser, live pull feed |
| **Forge** | `/forge` | Open packs from the 3-collection featured rotation (sign-in required) |
| **My avatars** | `/forge/collection` | Your inventory bag — generating, owned, and listed avatars |
| **Marketplace** | `/marketplace` | Browse, bid, sell, track Purchases/Sales (OpenSea/eBay/game-market UX) |
| **Reveal** | `/batches/:id` | Live generation progress for a pull or batch |

**Gacha:** each character has a sealed booster case (default 2,160 pulls). Only **3 characters** are pullable per rotation cycle. Watchlist alerts when saved collections return to the banner.

**Marketplace:** list collected `inst_*` avatars on character hub auctions; bids **escrow** ledger credits at bid time; settlement transfers ownership to the buyer. LiveView UI supports My avatars inventory, browse/search, closing soon, Purchases/Sales tabs, PubSub live updates, and polling fallback. See [docs/marketplace.md](docs/marketplace.md).

## Documentation

| Guide | Description |
|-------|-------------|
| [docs/README.md](docs/README.md) | Documentation hub and API map |
| [docs/development.md](docs/development.md) | Local dev, scripts, tests, data reset |
| [docs/authentication.md](docs/authentication.md) | Firebase browser + API auth |
| [docs/gacha-system.md](docs/gacha-system.md) | Rotation, booster cases, watchlist, realtime |
| [docs/gacha-content.md](docs/gacha-content.md) | Adding characters, variations, portraits |
| [docs/batches.md](docs/batches.md) | Batch API, collections, OpenAPI |
| [docs/marketplace.md](docs/marketplace.md) | LiveView UX, character hubs, auctions, bids, credits |
| [docs/marketplace-api.md](docs/marketplace-api.md) | Marketplace JSON API reference |
| [docs/production.md](docs/production.md) | Production deploy and Firestore |
| [docs/contributing.md](docs/contributing.md) | How to contribute, conventions, PR checklist |
| [docs/roadmap.md](docs/roadmap.md) | Planned features and priorities |
| [docs/decisions/](docs/decisions/README.md) | Architecture decision records |
| [docs/architecture/](docs/architecture/README.md) | Domain model, LiveView realtime |
| [docs/security.md](docs/security.md) | Auth, secrets, production hardening |
| [docs/legal.md](docs/legal.md) | Legal pages (terms, privacy, marketplace rules) |

## Authentication

- **Browser:** Firebase sign-in → `POST /auth/session` with ID token → Phoenix session cookie
- **API:** `Authorization: Bearer <Firebase ID token>` on protected routes

Public: landing, marketplace browse (including closing soon, recent sales, listing detail), gacha rotation JSON. Forge, collection pages, watchlist, marketplace bid/sell/my, and mutations require sign-in. Details: [docs/authentication.md](docs/authentication.md).

## LiveView routes

| Route | Access | Purpose |
|-------|--------|---------|
| `/` | Public | Landing + banner teaser + pull feed |
| `/login` | Guest | Firebase sign-in |
| `/forge` | Auth | Featured banner, open packs |
| `/forge/cases` | Auth | All character cases (filterable) |
| `/forge/watchlist` | Auth | Watched collections + notifications |
| `/forge/collection` | Auth | **My avatars** — inventory (generating / owned / listed) |
| `/marketplace` | Public | Browse collections, search, stat cards, previews |
| `/marketplace/ending-soon` | Public | Auctions closing within the hour |
| `/marketplace/recent-sales` | Public | Completed sales across all collections |
| `/marketplace/characters/:id` | Public | Character hub (for sale / sold / about) |
| `/marketplace/characters/:id/listings/:id` | Public | Listing detail and bid UI |
| `/marketplace/my` | Auth | My activity — selling, winning, purchases, sales, saved |
| `/marketplace/sell` | Auth | List an owned avatar (`?item=` optional) |
| `/batches/:id` | Auth | Generation reveal |

## HTTP API

### Public

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check (ledger + auth mode) |
| GET | `/api/gacha/rotation` | Featured banner (camelCase JSON) |
| GET | `/api/gacha/recent-pulls` | Community pull feed + live stats |
| GET | `/gacha/characters/:id/portrait` | Character reference portrait |
| GET | `/api/marketplace/openapi` | OpenAPI 3.1 for marketplace endpoints |
| GET | `/api/marketplace` | Marketplace overview |
| GET | `/api/marketplace/browse` | Browse character hubs (`?category=`) |
| GET | `/api/marketplace/discover` | Cross-character listing feed |
| GET | `/api/marketplace/recent-sales` | Completed sales feed |
| GET | `/api/marketplace/characters` | All hub metadata |
| GET | `/api/marketplace/characters/:id` | Character hub + active auctions |
| GET | `/api/marketplace/characters/:id/auctions` | Listings for character |
| GET | `/api/marketplace/characters/:id/auctions/:id` | Listing detail |
| GET | `/api/marketplace/characters/:id/price-history` | Sale + floor snapshots |

### Authenticated (`Authorization: Bearer …`)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/avatar` | Single avatar generation |
| POST | `/api/batches` | Create batch |
| POST | `/api/batches/preview` | Preview batch expansion |
| GET | `/api/batches/schema` | JSON Schema |
| GET | `/api/batches/openapi` | OpenAPI 3.1 |
| GET | `/api/batches/limits` | Tier limits |
| GET/DELETE | `/api/batches/:id` | Batch status / cancel |
| GET | `/api/gacha/watchlist` | Your watchlist |
| POST | `/api/gacha/watchlist/:character_id/toggle` | Watch / unwatch |
| POST | `/api/gacha/watchlist/acknowledge` | Dismiss banner notifications |
| GET | `/api/marketplace/collection` | Full inventory (My avatars) + summary |
| GET | `/api/marketplace/my-auctions` | Your active listings |
| GET | `/api/marketplace/my-bids` | Auctions you are winning |
| GET | `/api/marketplace/my-purchases` | Won auctions (purchase history) |
| GET | `/api/marketplace/my-sales` | Sold auctions (sales history) |
| GET | `/api/marketplace/my-saved` | Bookmarked listings |
| GET | `/api/marketplace/sellable` | Collected instances you can list |
| POST | `/api/marketplace/auctions` | Create listing |
| POST | `/api/marketplace/characters/:id/auctions/:id/bids` | Place bid |
| POST | `/api/marketplace/characters/:id/auctions/:id/saved` | Toggle saved bookmark |
| DELETE | `/api/marketplace/characters/:id/auctions/:id` | Cancel listing (no bids) |
| POST | `/api/marketplace/characters/:id/auctions/:id/settle` | Manual settle |

### Session (browser)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/session` | `{ "idToken": "..." }` → session cookie |
| DELETE | `/auth/session` | Sign out |

### Internal

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/internal/jobs/:id/{started,completed,failed}` | Optional job callbacks |

### Examples

```sh
# Featured banner
curl http://localhost:4000/api/gacha/rotation

# Community feed
curl http://localhost:4000/api/gacha/recent-pulls

# Single avatar (authenticated)
curl -X POST http://localhost:4000/api/avatar \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Studio portrait, cinematic lighting"}'

# Collection batch
npm run trigger:collection
npm run test:collection          # requires OPENROUTER_API_KEY
npm run test:collection:mock     # placeholder PNGs
```

## Architecture (brief)

```text
LiveView UI ──► Gacha (rotation, stock, registry, watchlist)
            ──► Batches ──► OpenRouter (image gen)
            ──► Marketplace ──► Ledger (credits)
            ──► PubSub (gacha:rotation, gacha:activity, marketplace:*, batch:*)
```

- **Catalog:** `backend/priv/gacha/` (content, no deploy needed for JSON-only changes)
- **Runtime gacha data:** `GACHA_DATA_DIR` (registry + watchlist JSON)
- **Dev stores:** in-memory batches/marketplace, file ledger
- **Prod stores:** Firestore for batches, ledger, marketplace

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENROUTER_API_KEY` | — | Required for real image generation |
| `NEXT_PUBLIC_FIREBASE_*` | — | Firebase web client config |
| `FIREBASE_PROJECT_ID` | — | Server-side Firebase |
| `VERIFY_FIREBASE_SIGNATURE` | `true` | `false` only for local claim checks |
| `PORT` | `4000` | HTTP port |
| `AVATAR_SUBSCRIPTION_TIER` | `studio` | Batch quota tier |
| `GACHA_DATA_DIR` | `backend/tmp/gacha` | Registry + watchlist |
| `GACHA_ROTATION_DURATION_SECONDS` | `86400` | Banner cycle (60s in test) |
| `LEDGER_DATA_DIR` | `backend/tmp/ledger` | Dev credits ledger |
| `B2_*` | — | Backblaze B2 for uploaded images |
| `SECRET_KEY_BASE` | — | Required in production |
| `GOOGLE_APPLICATION_CREDENTIALS` | — | Firestore (prod) |

App config: `gacha_rotation_per_cycle` = **3** featured collections per banner.

## Build and test

```sh
npm run build
cd backend && mix test    # 242+ tests
npm run clean
```

See [docs/ci.md](docs/ci.md) for the GitHub Actions workflow.

## Production

```sh
MIX_ENV=prod mix run --no-halt
```

Required: `SECRET_KEY_BASE`, `OPENROUTER_API_KEY`, Firebase credentials, Firestore service account.

See [docs/production.md](docs/production.md) for deploy checklist and Firestore layout.

## Contributing

See [docs/contributing.md](docs/contributing.md) for setup, code conventions, and pull request expectations. Planned work is tracked in [docs/roadmap.md](docs/roadmap.md). Root shortcuts: [CONTRIBUTING.md](CONTRIBUTING.md), [ROADMAP.md](ROADMAP.md).
