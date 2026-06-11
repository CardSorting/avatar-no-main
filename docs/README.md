# Documentation

Galx (Avatar Forge) is an Elixir/Phoenix LiveView app for prompt-led avatar generation, sealed-case gacha pulls, and a character-centric auction marketplace.

## Start here

| If you want to… | Read |
|-----------------|------|
| Run the app locally | [Development guide](development.md) |
| Contribute code, content, or docs | [Contributing](contributing.md) |
| See planned features and priorities | [Roadmap](roadmap.md) |
| Review security model | [Security](security.md) |
| Understand LiveView realtime (PubSub vs polling) | [Architecture](architecture/README.md) |
| Understand sign-in (browser + API) | [Authentication](authentication.md) |
| Learn how gacha pulls and rotation work | [Gacha system](gacha-system.md) |
| Add characters or style variations | [Gacha content](gacha-content.md) |
| Integrate batch generation | [Batches API](batches.md) |
| Use or extend the marketplace UI / API | [Marketplace](marketplace.md) · [Marketplace API](marketplace-api.md) |
| Deploy to production | [Production](production.md) |
| Understand design decisions | [Architecture decisions](decisions/README.md) |

## System overview

```mermaid
flowchart TB
  subgraph clients [Clients]
    Browser[Browser LiveView]
    API[HTTP API clients]
  end

  subgraph auth [Auth]
    Firebase[Firebase Auth]
    Session[Phoenix session cookie]
    Bearer[Bearer ID token]
  end

  subgraph core [Core services]
    Gacha[Gacha: rotation, stock, registry]
    Batches[Batch orchestration + OpenRouter]
    Market[Marketplace auctions]
    Ledger[Credits ledger]
  end

  subgraph realtime [Realtime]
    PubSub[Phoenix PubSub]
  end

  Browser --> Firebase
  Firebase --> Session
  API --> Bearer
  Session --> Gacha
  Bearer --> Gacha
  Session --> Market
  Bearer --> Market
  Gacha --> Batches
  Gacha --> PubSub
  Market --> Ledger
  Market --> Gacha
  Batches --> Gacha
```

**Data flow in one sentence:** users sign in with Firebase; gacha pulls mint unique `inst_*` instances from sealed booster-case stock and queue a one-job image batch; finished avatars land in **My avatars**; they can be listed on character hub auctions; bids escrow credits; settlement transfers ownership to the buyer and credits the seller.

## Guides

| Doc | What it covers |
|-----|----------------|
| [Development](development.md) | Setup, env vars, scripts, testing, resetting local data |
| [Contributing](contributing.md) | Workflow, conventions, PR checklist, module layout |
| [Roadmap](roadmap.md) | Planned features, priorities, portrait backlog |
| [Architecture](architecture/README.md) | Domain model, LiveView realtime |
| [CI](ci.md) | GitHub Actions workflow and local parity |
| [Production](production.md) | Deploy, Firestore, pre-flight checklist |
| [Authentication](authentication.md) | Firebase browser flow, API tokens, session plugs |
| [Gacha system](gacha-system.md) | Booster cases, featured rotation, pulls, watchlist, realtime |
| [Gacha content](gacha-content.md) | Characters, variations, print runs, portraits |
| [Batches API](batches.md) | Avatar jobs, programmatic collections, limits, OpenAPI |
| [Marketplace](marketplace.md) | LiveView UX, character hubs, auctions, bids, credits |
| [Marketplace API](marketplace-api.md) | JSON API reference, errors, OpenAPI document |
| [Security](security.md) | Auth, secrets, production hardening |
| [Legal (planned)](legal.md) | Terms, privacy, marketplace rules outline |

## Surfaces

| Surface | URL | Auth |
|---------|-----|------|
| Landing | `/` | Public — banner teaser, live stats, pull feed |
| Sign in | `/login` | Guest only |
| Gacha forge | `/forge`, `/forge/cases`, `/forge/watchlist` | Required |
| **My avatars** | `/forge/collection` | Required — inventory bag (generating, owned, listed) |
| Marketplace home | `/marketplace` | Public browse; bid/sell/my require sign-in |
| Marketplace closing soon | `/marketplace/ending-soon` | Public |
| Marketplace recent sales | `/marketplace/recent-sales` | Public |
| Character collection | `/marketplace/characters/:id` | Public |
| Listing detail | `/marketplace/characters/:id/listings/:id` | Public view; bid requires sign-in |
| My activity | `/marketplace/my` (`?tab=selling\|winning\|purchases\|sales\|saved`) | Required |
| Sell | `/marketplace/sell` (`?item=<collectibleId>` optional) | Required |
| Batch reveal | `/batches/:id` | Required |

See [Marketplace](marketplace.md) for navigation patterns, query parameters, and auto-refresh behavior.

## HTTP API map

### Public (no `Authorization` header)

```text
GET  /health
GET  /api/gacha/rotation
GET  /api/gacha/recent-pulls
GET  /gacha/characters/:character_id/portrait
GET  /api/marketplace/openapi
GET  /api/marketplace
GET  /api/marketplace/browse
GET  /api/marketplace/discover
GET  /api/marketplace/recent-sales
GET  /api/marketplace/characters
GET  /api/marketplace/characters/:character_id
GET  /api/marketplace/characters/:character_id/auctions
GET  /api/marketplace/characters/:character_id/auctions/:auction_id
GET  /api/marketplace/characters/:character_id/price-history
```

### Authenticated

Send `Authorization: Bearer <Firebase ID token>`.

```text
POST   /api/avatar
POST   /api/batches
POST   /api/batches/preview
GET    /api/batches/schema
GET    /api/batches/openapi
GET    /api/batches/limits
GET    /api/batches/:id
DELETE /api/batches/:id

GET  /api/gacha/watchlist
POST /api/gacha/watchlist/:character_id/toggle
POST /api/gacha/watchlist/acknowledge

GET    /api/marketplace/collection
GET    /api/marketplace/my-auctions
GET    /api/marketplace/my-bids
GET    /api/marketplace/my-purchases
GET    /api/marketplace/my-sales
GET    /api/marketplace/my-saved
GET    /api/marketplace/sellable
POST   /api/marketplace/auctions
POST   /api/marketplace/characters/:character_id/auctions/:auction_id/bids
POST   /api/marketplace/characters/:character_id/auctions/:auction_id/saved
DELETE /api/marketplace/characters/:character_id/auctions/:auction_id
POST   /api/marketplace/characters/:character_id/auctions/:auction_id/settle
```

### Browser session

```text
POST   /auth/session    { "idToken": "..." }
DELETE /auth/session
```

### Internal (optional job callbacks)

```text
POST /api/internal/jobs/:id/{started,completed,failed}
```

Full route tables and examples live in the [root README](../README.md) and per-topic guides above.

## Runtime stores

| Concern | Dev / test | Production |
|---------|------------|------------|
| Gacha registry + watchlist | JSON under `GACHA_DATA_DIR` | Same (file-backed) |
| Batch state | In-memory | Firestore |
| Credits ledger | File store under `LEDGER_DATA_DIR` | Firestore |
| Marketplace auctions | In-memory | Firestore |

## Test suite

```sh
cd backend && mix test
```

242+ tests cover gacha rotation, watchlist, activity feeds, marketplace domain logic (bid escrow, ownership transfer, inventory), marketplace PubSub, LiveView tests (marketplace + forge collection), batches, and Firebase auth helpers.

**Contributing:** see [contributing.md](contributing.md) for PR expectations and code conventions. **Planned work:** [roadmap.md](roadmap.md). **CI:** [ci.md](ci.md) (runs on every PR).
