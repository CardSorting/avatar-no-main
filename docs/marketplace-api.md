# Marketplace HTTP API reference

Machine-oriented reference for JSON clients. See [Marketplace](marketplace.md) for browser UX.

All paths are prefixed with `/api`. Responses use **camelCase** keys unless noted.

## Authentication

| Scope | Authentication |
|-------|----------------|
| Public browse | None |
| Account endpoints and mutations | Auth.js session cookie |

→ [Authentication](authentication.md)

---

## Public endpoints

### `GET /api/marketplace/browse`

Character hub cards for grid browse.

| Query | Type | Description |
|-------|------|-------------|
| `category` | string | Filter by catalog category slug (e.g. `netrunners`) |

**Response:** `{ "characters": [ … ] }` — browse maps with `listingsLabel`, `floorPriceLabel`, `endingSoonCount`, portrait URLs.

### `GET /api/marketplace/recent-sales`

Completed sales across all hubs.

| Query | Type | Description |
|-------|------|-------------|
| `limit` | integer | 1–50, default 12 |

**Response:** `{ "sales": [ … ] }` — sold auctions with `characterName`, `soldAtLabel`, etc.

### `GET /api/marketplace/characters/:character_id`

Single collection hub + active auctions.

**Response:** `{ "hub": { … }, "auctions": [ … ] }`  
**404** — unknown character

### `GET /api/marketplace/characters/:character_id/auctions/:auction_id`

Single listing detail.

**Response:** `{ "listing": { … }, … }` (presenter-enriched auction map)  
**404** — listing or character not found

### `GET /api/marketplace/characters/:character_id/price-history`

Persisted sale snapshots for a character collection — hammer price and hub floor after each settled sale.

| Query | Type | Description |
|-------|------|-------------|
| `limit` | integer | 1–50, default 30 |

**Response:** `{ "characterId": "…", "history": [ … ] }`

Each history row includes `salePrice`, `salePriceLabel`, `floorPrice`, `floorPriceLabel`, `soldAt`, `soldAtLabel`, `auctionId`.

---

## Authenticated endpoints

Require a valid Auth.js account session. The stable account id is resolved
server-side; clients cannot select a `user_id`.

### `GET /api/marketplace/my-auctions`

Seller's active listings.

**Response:** `{ "auctions": [ … ] }`

### `GET /api/marketplace/my-bids`

Auctions where the caller is the high bidder.

**Response:** `{ "auctions": [ … ] }`

### `GET /api/marketplace/my-saved`

Active listings the caller bookmarked (same data as LiveView My activity → Saved).

**Response:** `{ "listings": [ … ] }`

### `POST /api/marketplace/characters/:character_id/auctions/:auction_id/saved`

Toggle bookmark on an active listing.

**200** — `{ "saved": true }` when bookmarked, `{ "saved": false }` when removed

### `GET /api/marketplace/sellable`

Collected instances the user can list (has image, not already listed).

**Response:** `{ "items": [ … ] }`

### `GET /api/marketplace/collection`

Full owned inventory (Forge **My avatars**). Includes pending pulls still generating and collected avatars ready to sell.

Each item includes `listingStatus`:

| Value | Meaning |
|-------|---------|
| `generating` | Image still rendering — includes `batchId` and `batchPath` to track progress |
| `owned` | Ready in inventory (not listed) |
| `listed` | Active auction — includes `auctionId` and `listingPath` |

**Response:** `{ "items": [ … ], "summary": { "total", "ready", "owned", "listed", "generating", "summaryLabel" } }`.

### `GET /api/marketplace/my-sales`

Completed auctions the caller sold. Query: `limit` (default 20, max 50).

**Response:** `{ "sales": [ … ] }` — sold auction maps with presenter labels.

### `GET /api/marketplace/my-purchases`

Completed auctions the caller won (purchase history). Query: `limit` (default 20, max 50).

**Response:** `{ "purchases": [ … ] }` — sold auction maps with presenter labels.

### `POST /api/marketplace/auctions`

Create a listing.

**Body:**

```json
{
  "collectibleId": "inst_abc123",
  "startPrice": 100
}
```

**201** — created auction map  
**Errors:** see [Error catalog](#error-catalog)

### `POST /api/marketplace/characters/:character_id/auctions/:auction_id/bids`

Place a bid.

**Body:**

```json
{ "amount": 150 }
```

**200** — updated auction map  
**429** — more than 15 bids per minute from this user (`:rate_limited`)

### `DELETE /api/marketplace/characters/:character_id/auctions/:auction_id`

Cancel listing (seller, zero bids, still active).

**200** — cancelled auction map

### `POST /api/marketplace/characters/:character_id/auctions/:auction_id/settle`

Manually settle an ended auction (when auto-settle disabled).

**200** — settled auction map

---

## Auction object (common fields)

Maps returned by `Auction.to_map/1` + `Presenter`:

| Field | Type | Notes |
|-------|------|-------|
| `id` | string | Auction id |
| `characterId` | string | Hub slug |
| `variationId` | string | Style variation |
| `collectibleId` | string | Owned `inst_*` id |
| `sellerUid` | string | Stable account id |
| `imageUrl` | string | Generated avatar URL |
| `status` | string | `active`, `sold`, `cancelled`, `expired` |
| `startPrice` | integer | Credits |
| `currentBid` | integer | High bid (0 if none) |
| `minimumBid` | integer | Next valid bid |
| `bidCount` | integer | |
| `highestBidderUid` | string \| null | |
| `endsAt` | ISO8601 | |
| `active` | boolean | Computed |
| `endingSoon` | boolean | `< 1 hour` remaining |
| `statusLabel` | string | Human label |
| `priceLabel` | string | Human label |
| `timeRemainingLabel` | string | Human label |

Bid rules: [Marketplace — Bid rules](marketplace.md#bid-rules).

---

## Collection item (`GET /api/marketplace/collection`)

Each item in `items`:

| Field | Type | Notes |
|-------|------|-------|
| `collectibleId` | string | `inst_*` id |
| `characterId` | string | Catalog slug |
| `variationId` | string | Style variation |
| `displayName` | string | Card title |
| `characterName` | string | Hub name |
| `variationName` | string | Style name |
| `imageUrl` | string \| null | Null while generating |
| `listingStatus` | string | `generating`, `owned`, or `listed` |
| `listingStatusLabel` | string | Human label |
| `actionLabel` | string | Suggested CTA copy |
| `auctionId` | string | When `listed` |
| `listingPath` | string | LiveView path when `listed` |
| `batchId` | string | When `generating` |
| `batchPath` | string | `/batches/:id` when `generating` |
| `collectedAt` | ISO8601 \| null | When image finished |

`summary` (`CollectionSummary`):

| Field | Description |
|-------|-------------|
| `total` | All instances (pending + collected) |
| `ready` | Finished images not listed |
| `owned` | Same as ready (alias for clients) |
| `listed` | Active auctions |
| `generating` | Pending batch jobs |
| `summaryLabel` | One-line human summary |

---

## Error catalog

Errors return JSON: `{ "error": "<message>" }`.

| HTTP | Reason atom | Message (typical) |
|------|-------------|-------------------|
| 400 | `:bid_too_low` | Bid is below the minimum |
| 400 | `:invalid_start_price` | Invalid start price |
| 400 | `:missing_collectible_id` | collectibleId is required |
| 402 | `:insufficient_credits` | Insufficient credits |
| 429 | `:rate_limited` | Too many bids. Please wait and try again. |
| 403 | `:not_owner` | You do not own this collectible |
| 403 | `:forbidden` | Forbidden |
| 404 | `:not_found` | Auction / listing not found |
| 404 | `:collectible_not_found` | Collectible not found |
| 409 | `:already_listed` | This avatar is already listed |
| 409 | `:auction_not_active` | Auction is not active |
| 409 | `:auction_has_bids` | Cannot cancel an auction with bids |
| 409 | `:cannot_bid_on_own_auction` | Cannot bid on your own auction |
| 409 | `:missing_avatar_image` | Collectible has no generated image |
| 409 | `:collectible_not_collected` | Collectible is not ready for sale |
| 503 | — | Marketplace unavailable / operation failed |

---

## Examples

```sh
# Browse
curl -s http://localhost:3000/api/marketplace/browse | jq .

# My avatars inventory (signed in)
curl -s http://localhost:3000/api/marketplace/collection \
  -H "Authorization: Bearer $TOKEN" | jq .

# Purchase / sales history
curl -s http://localhost:3000/api/marketplace/my-purchases \
  -H "Authorization: Bearer $TOKEN" | jq .
curl -s http://localhost:3000/api/marketplace/my-sales \
  -H "Authorization: Bearer $TOKEN" | jq .

# Create listing
curl -s -X POST http://localhost:3000/api/marketplace/auctions \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"collectibleId":"inst_abc","startPrice":100}' | jq .

# Bid
curl -s -X POST http://localhost:3000/api/marketplace/characters/cipher_nine/auctions/auc_xyz/bids \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"amount":150}' | jq .

# Toggle saved bookmark
curl -s -X POST http://localhost:3000/api/marketplace/characters/cipher_nine/auctions/auc_xyz/saved \
  -H "Authorization: Bearer $TOKEN" | jq .
```

---

## Related

- [Marketplace](marketplace.md) — UX, flows, config
- [Authentication](authentication.md) — tokens and session
- [Architecture — Domain model](architecture/domain-model.md) — credits and ownership
- [Roadmap](roadmap.md) — pagination and webhooks
