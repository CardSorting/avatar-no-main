# Marketplace

Character-centric auction marketplace for owned gacha avatars. Listings are organized under **base character hubs** (e.g. all Cipher Nine auctions share one collection page) — not per-user storefronts.

Public users can browse, view listings, and see recent sales. Signed-in users bid with credits, list owned collectibles, and manage activity.

## Concepts

| Term | Meaning |
|------|---------|
| **Character hub** | Shared marketplace page for one `character_id` |
| **Listing / auction** | Timed auction for one owned `inst_*` collectible |
| **Template** | `(character_id, variation_id)` print type — many instances can exist |
| **Credits** | In-app currency for bids (ledger-backed) |
| **Floor price** | Lowest active bid on a character hub |

Familiar UX patterns: OpenSea-style collection browse, eBay-style ending-soon and bids, game-item-market sell-from-inventory.

## LiveView routes

| Route | Access | Purpose |
|-------|--------|---------|
| `/marketplace` | Public | Browse character hubs, ending soon, recent sales |
| `/marketplace/ending-soon` | Public | Auctions closing within the hour |
| `/marketplace/characters/:id` | Public | Character hub + active listings |
| `/marketplace/characters/:id/listings/:id` | Public | Listing detail, bid UI |
| `/marketplace/my` | Auth | Your active bids and listings |
| `/marketplace/sell` | Auth | List a collected avatar |

Signed-in users see a **featured forge banner** strip on marketplace browse linking to `/forge`.

## User flows

### Browse (public)

1. Open `/marketplace`.
2. Filter by category; view floor prices and listing counts.
3. Drill into a character hub or listing detail.

### Bid (authenticated)

1. Open a listing on `/marketplace/characters/:character_id/listings/:auction_id`.
2. Enter bid amount ≥ minimum next bid.
3. Credits escrow via ledger; previous high bidder refunded on outbid.

### Sell (authenticated)

1. Go to `/marketplace/sell`.
2. Choose a **collected** instance from your gacha inventory (`sellable` API).
3. Set starting price; auction runs for configured duration (default 7 days).

### Settlement

`Marketplace.Settler` (enabled by default in dev/prod) finalizes ended auctions:

- Highest bid wins → ownership transfers, seller credited
- No bids → listing expires

Disable auto-settle in test: `config :avatar_backend, :marketplace_auto_settle, false`.

## Data model

### Firestore layout (production)

```text
marketplace_characters/{characterId}           # character hub stats
marketplace_characters/{characterId}/auctions/{auctionId}
```

### In-memory (dev/test default)

`AvatarBackend.Marketplace.Store.InMemory` — process-local, resets on restart.

### Auction fields

| Field | Description |
|-------|-------------|
| `character_id` | Base character hub |
| `variation_id` | Print run type |
| `collectible_id` | Unique `inst_*` being sold |
| `seller_uid` | Firebase UID |
| `start_price` | Opening bid (credits) |
| `current_bid` | High bid so far |
| `ends_at` | Auction deadline |
| `status` | `active`, `sold`, `cancelled`, `expired` |

Ownership transfer on sale updates `Registry` via `transfer_ownership/3`.

## Elixir modules

| Module | Role |
|--------|------|
| `AvatarBackend.Marketplace` | Public API: browse, bid, sell, settle |
| `AvatarBackend.Marketplace.Auction` | Listing struct + JSON map |
| `AvatarBackend.Marketplace.CharacterHub` | Per-character stats and browse cards |
| `AvatarBackend.Marketplace.Presenter` | Human labels (`statusLabel`, `timeRemainingLabel`, …) |
| `AvatarBackend.Marketplace.Settler` | GenServer auto-settlement |
| `AvatarBackend.Marketplace.Store` | Behaviour |
| `AvatarBackend.Marketplace.Store.InMemory` | Dev/test store |
| `AvatarBackend.Marketplace.Store.Firestore` | Production persistence |
| `AvatarBackend.Ledger` | Credits for bids |
| `AvatarBackend.Gacha.Registry` | Owned instance source of truth |

## HTTP API

### Public

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/marketplace` | Overview stats + ending soon preview |
| GET | `/api/marketplace/browse` | Character hub cards (`?category=`) |
| GET | `/api/marketplace/discover` | Cross-character listings (`?sort=`, `?ending_soon=`) |
| GET | `/api/marketplace/recent-sales` | Completed sales feed |
| GET | `/api/marketplace/characters` | All hub metadata |
| GET | `/api/marketplace/characters/:id` | Hub + active auctions |
| GET | `/api/marketplace/characters/:id/auctions` | Listings for character |
| GET | `/api/marketplace/characters/:id/auctions/:id` | Listing detail |

Presenter-enriched responses include `statusLabel`, `priceLabel`, `timeRemainingLabel`, `endingSoon`.

### Authenticated

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/marketplace/my-auctions` | Your active listings |
| GET | `/api/marketplace/my-bids` | Auctions you are winning or trailing |
| GET | `/api/marketplace/sellable` | Collected instances you can list |
| POST | `/api/marketplace/auctions` | Create listing |
| POST | `.../auctions/:id/bids` | Place bid |
| DELETE | `.../auctions/:id` | Cancel your listing |
| POST | `.../auctions/:id/settle` | Manual settle (if auto-settle off) |

All authenticated routes require `Authorization: Bearer <Firebase ID token>`.

### Example: browse

```sh
curl http://localhost:4000/api/marketplace/browse
curl "http://localhost:4000/api/marketplace/browse?category=netrunners"
```

### Example: create listing

```sh
curl -X POST http://localhost:4000/api/marketplace/auctions \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"collectibleId": "inst_abc123", "startPrice": 100}'
```

Requires a **collected** registry entry you own with a generated `imageUrl`.

### Example: place bid

```sh
curl -X POST http://localhost:4000/api/marketplace/characters/cipher_nine/auctions/auc_abc/bids \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"amount": 150}'
```

### Bid rules

| Rule | Detail |
|------|--------|
| Minimum first bid | `start_price` |
| Subsequent bids | `current_bid + marketplace_bid_increment` (default **+1** credit) |
| Self-bid | Rejected (`:cannot_bid_on_own_auction`) |
| Credits | Bid amount must be ≤ ledger balance (`:insufficient_credits` → **402**) |
| Outbid | Previous high bidder refunded when a higher bid is placed |

### API error codes

| Reason | HTTP | Message |
|--------|------|---------|
| `:not_found` | 404 | Auction not found |
| `:character_not_found` | 404 | Character not found |
| `:collectible_not_found` | 404 | Collectible not found |
| `:forbidden` / `:not_owner` | 403 | Ownership or permission |
| `:collectible_not_collected` | 409 | Collectible is not ready for sale |
| `:missing_avatar_image` | 409 | Collectible has no generated image |
| `:already_listed` | 409 | This avatar is already listed |
| `:auction_not_active` | 409 | Auction is not active |
| `:auction_still_active` | 409 | Auction has not ended yet |
| `:auction_has_bids` | 409 | Cannot cancel an auction with bids |
| `:cannot_bid_on_own_auction` | 409 | Cannot bid on your own auction |
| `:bid_too_low` | 400 | Bid is below the minimum |
| `:invalid_start_price` | 400 | Invalid start price |
| `:missing_collectible_id` | 400 | collectibleId is required |
| `:insufficient_credits` | 402 | Insufficient credits |

## Credits / ledger

Bids spend credits from the user's ledger account.

| Environment | Store |
|-------------|-------|
| Dev / test | `Ledger.Store.File` under `LEDGER_DATA_DIR` |
| Production | `Ledger.Store.Firestore` |

Default dev balance is configured in `config.exs` (`initial_credits`, `credits_limit`).

## Configuration

| Variable / config | Default | Purpose |
|-------------------|---------|---------|
| `marketplace_auction_duration_seconds` | `604800` (7d) | New listing length |
| `marketplace_bid_increment` | `1` | Minimum bid step |
| `marketplace_auto_settle` | `true` | Background settlement GenServer |
| Prod store | Firestore | `AvatarBackend.Marketplace.Store.Firestore` |

Test config uses 1-hour auctions and in-memory store.

## Testing

```sh
cd backend && mix test test/marketplace*
```

Marketplace tests use in-memory store and file ledger; they do not require Firestore.

## Related

- [Gacha system](gacha-system.md) — how instances are minted
- [Gacha content](gacha-content.md) — character catalog that defines hubs
- [Authentication](authentication.md) — bids and listings require bearer token
- [Development](development.md) — reset in-memory marketplace by restarting
