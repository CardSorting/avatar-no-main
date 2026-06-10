# Production deployment

Running Galx in production: required configuration, Firestore stores, and operational checks.

For local development see [Development](development.md). For CI see [CI](ci.md).

## Overview

| Concern | Dev / test | Production |
|---------|------------|------------|
| HTTP server | Bandit on `PORT` (4000) | Same; set `PHX_HOST`, `SECRET_KEY_BASE` |
| Batches | In-memory store | `AvatarBackend.Batches.Store.Firestore` |
| Credits ledger | File store (`LEDGER_DATA_DIR`) | `AvatarBackend.Ledger.Store.Firestore` |
| Marketplace | In-memory store | `AvatarBackend.Marketplace.Store.Firestore` |
| Gacha registry + watchlist | JSON files (`GACHA_DATA_DIR`) | Same (file-backed today) |
| Firebase verification | Can disable locally | **Must** verify signatures |

Configured in `backend/config/prod.exs`.

## Required environment variables

| Variable | Purpose |
|----------|---------|
| `SECRET_KEY_BASE` | Phoenix session signing — generate with `cd backend && mix phx.gen.secret` |
| `OPENROUTER_API_KEY` | Image generation |
| `NEXT_PUBLIC_FIREBASE_*` | Browser Firebase client (all six fields) |
| `FIREBASE_PROJECT_ID` | Server token verification |
| `GOOGLE_APPLICATION_CREDENTIALS` **or** `FIREBASE_SERVICE_ACCOUNT_JSON` | Firestore REST + Firebase admin |

Recommended:

| Variable | Purpose |
|----------|---------|
| `PHX_HOST` | Public hostname for URL generation |
| `LISTEN_HOST` | Bind address (default `0.0.0.0` in prod) |
| `VERIFY_FIREBASE_SIGNATURE` | `true` (default) |
| `B2_*` | Optional CDN for generated images |

See `.env.example` for the full list.

## Build and run

```sh
cd backend
MIX_ENV=prod mix deps.get --only prod
MIX_ENV=prod mix compile
MIX_ENV=prod mix run --no-halt
```

Or from repo root: `npm run start` (runs `mix run --no-halt` in `backend/`).

## Firestore layout

### Marketplace

From `AvatarBackend.Marketplace.Store.Firestore`:

```text
marketplace_characters/{characterId}           # hub stats (floor, active count, …)
marketplace_characters/{characterId}/auctions/{auctionId}   # listing documents
```

Hub fields include: `character_id`, `name`, `category`, `active_auctions`, `total_sold`, `floor_price`, `preview_image_url`, `updated_at`.

### Batches & ledger

Batch job state and credit journal entries use separate Firestore collections via their store modules. Marketplace bids escrow credits through the ledger — ensure both Firestore adapters are reachable before accepting traffic.

## Pre-flight checklist

Before pointing users at production:

- [ ] `curl https://<host>/health` — `status: ok`, auth mode `firebase`
- [ ] Sign in at `/login` — session cookie established
- [ ] Open `/forge` — pull creates batch and reveal page loads
- [ ] `GET /api/gacha/rotation` — public JSON returns banner
- [ ] `GET /api/marketplace` — overview returns counts
- [ ] Create test listing + bid with two Firebase users — credits move correctly
- [ ] Confirm `Marketplace.Settler` runs (auto-settle enabled unless disabled in config)

## Staging validation (roadmap M3)

Dev uses in-memory marketplace. Before relying on Firestore in prod:

1. Deploy to a staging environment with `AvatarBackend.Marketplace.Store.Firestore`.
2. Run marketplace domain scenarios: create listing, bid, outbid refund, settle, cancel.
3. Verify hub `floor_price` and `active_auctions` update after writes.
4. Load-test discover/recent-sales queries if catalog grows.

Track progress in [Roadmap — Platform](roadmap.md#platform--production--planned).

## Hardening flags

Production config enables:

- `strict_production_hardening: true`
- `require_spend_request_id: true` on credit spends
- Firebase signature verification (unless explicitly overridden)

Do not set `VERIFY_FIREBASE_SIGNATURE=false` in production.

## Gacha catalog deploys

Character JSON and portraits under `backend/priv/gacha/` ship with the release artifact — no separate content deploy for catalog-only changes. Restart the server after updating catalog files in a running deployment.

## Observability (planned)

Structured logging for bid/settle and extended health metrics are on the [roadmap](roadmap.md#platform--production--planned). Today:

```sh
curl https://<host>/health
```

Returns ledger store type, auth mode, and integrity flags.

## Related

- [Development](development.md) — local stores and reset
- [Authentication](authentication.md) — Firebase setup
- [Marketplace](marketplace.md) — auction rules and API
- [CI](ci.md) — pre-merge test gate
- [Roadmap](roadmap.md) — Firestore staging, observability
