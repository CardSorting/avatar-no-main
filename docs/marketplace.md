# Marketplace

Character-centric auction marketplace for owned gacha avatars. Listings live under **base character hubs** (e.g. all Cipher Nine auctions share one collection page) — not per-user storefronts.

The LiveView UI follows familiar patterns from **OpenSea** (collection browse), **eBay** (closing soon / my bids), and **game item markets** (sell from inventory). Public users can browse, search, and view sales. Signed-in users bid with credits, track activity, and list collected instances.

## Design principles

| Principle | How it shows up |
|-----------|-----------------|
| **Collections first** | Browse by character hub, not seller profile |
| **Urgency without noise** | “Closing soon” is a first-class destination with badges and counts |
| **Approachable for guests** | Browse, recent sales, and listing detail are public; sign-in CTAs are contextual |
| **Credits are safe** | Trust copy + outbid refunds surfaced on bid forms and wallet bar |
| **Polling + PubSub** | PubSub for bid/outbid flashes; polling remains as fallback refresh |
| **Saved listings** | Bookmark auctions on listing detail; My activity → Saved tab |
| **Human labels everywhere** | `Presenter` enriches API and UI maps with friendly copy |

## LiveView routes

| Route | Live action | Access | Purpose |
|-------|-------------|--------|---------|
| `/marketplace` | `:index` | Public | Home: stat cards, browse, search, closing soon preview, recent sales preview |
| `/marketplace/ending-soon` | `:ending_soon` | Public | All auctions ending within the next hour |
| `/marketplace/recent-sales` | `:recent_sales` | Public | Completed sales across all collections |
| `/marketplace/characters/:character_id` | `:character` | Public | Collection hub: for sale, recently sold, about |
| `/marketplace/characters/:character_id/listings/:auction_id` | `:listing` | Public | Listing detail, bid/sell UI |
| `/marketplace/my` | `:my` | Auth | Your listings, winning bids, purchases, sales history, and saved bookmarks (`?tab=selling\|winning\|purchases\|sales\|saved`) |
| `/marketplace/sell` | `:sell` | Auth | List a collected avatar |

Implementation: `AvatarBackendWeb.MarketplaceLive` + `AvatarBackendWeb.MarketplaceComponents`.

## Navigation architecture

Familiar patterns from game inventories and auction sites: **inventory first** (My avatars), **activity hub** (My activity tabs), and **collection browse** (character hubs).

```text
┌─────────────────────────────────────────────────────────────┐
│  Site header: Forge | Marketplace | My avatars (signed in)    │
├─────────────────────────────────────────────────────────────┤
│  Marketplace tabs: Collections | Closing soon | My avatars  │
│                    | My activity | Sell  (guest: Sign in)   │
├─────────────────────────────────────────────────────────────┤
│  Wallet bar (signed in): balance + shortcuts                │
│  Inventory bar (home, when you own avatars): My avatars/Sell│
├─────────────────────────────────────────────────────────────┤
│  Page content                                               │
├─────────────────────────────────────────────────────────────┤
│  Mobile bottom nav: Browse | Soon | My bids | Sell / Sign in│
└─────────────────────────────────────────────────────────────┘
```

| Element | Role |
|---------|------|
| **Site header** | Global wayfinding — **My avatars** always one click away when signed in |
| **Top tabs** | Primary section switcher; closing-soon tab shows live count badge |
| **My avatars tab** | Shortcut to `/forge/collection` (inventory / sell-from-bag) |
| **Mobile nav** | Thumb-friendly duplicate of top tabs on small screens |
| **Breadcrumbs** | `All collections → …` on every sub-page |
| **Subpage footer** | Quick links (Browse, Closing soon, Recent sales, My activity, Sell) on secondary pages |
| **Index jump nav** | Anchor links: Closing soon · Browse · Recent sales |
| **Wallet bar** | Credit balance + shortcuts (only when signed in) |
| **Inventory quick bar** | On marketplace home when you own avatars — summary + My avatars / Sell; live-updates when you win or sell |
| **Tab badges** | My avatars shows inventory count; My activity shows active winning-bid count (eBay-style) |
| **Mobile bottom nav** | Browse · Soon · **Avatars** (bag) · Activity · Sell — thumb-friendly inventory access |
| **Journey map** | On My activity — Forge → My avatars → Sell or Bid → Purchases / Sales |
| **Guest banner** | Persistent sign-in prompt on all marketplace pages for guests |
| **Live inventory** | My avatars refreshes when a pack image finishes generating or a won auction settles |

**End-to-end journey** (mirrors OpenSea collection + eBay purchases/sales):

```text
Forge → My avatars → Sell / Bid → Win → Purchases + My avatars (buyer)
                              → Sell → Sales + credits (seller)
```

Signed-in users also see the **featured forge banner** strip on the marketplace home (`GachaComponents.marketplace_banner_strip`) linking to `/forge`.

## Page guide

### Home — `/marketplace`

**Stat cards** (clickable when data exists):

- Items for sale → `?view=listings`
- Closing soon → `/marketplace/ending-soon`
- Active collections → `?view=listings`
- Recent sales → `/marketplace/recent-sales`

**Sections:**

1. Welcome empty state when nothing is listed yet
2. Guest 3-step quick start (Forge → browse or closing soon → sign in)
3. Collapsible “How the marketplace works”
4. Urgency banner when auctions end within the hour
5. **Closing soon** preview grid + “View all”
6. **Collections with listings** grid
7. **Browse collections** with search, category chips, view/sort filters
8. **Recent sales** preview + “View all”
9. Footer FAQ accordion

**Query parameters:**

| Param | Values | Effect |
|-------|--------|--------|
| `category` | catalog category slug | Filter character cards |
| `q` | search string | Filter by character name (debounced) |
| `view` | `all`, `listings` | All characters vs. only those with active listings |
| `browse_sort` | `listings_desc`, `name_asc`, `price_asc` | Sort browse grids |
| `sort` | listing sort keys | Used when linking from other pages |

Active filter chips and a **Clear** control on search let users undo filters quickly. **Quick links** chips jump to Closing soon and Recent sales when counts are non-zero.

**Auto-refresh:** overview and browse data every **90 seconds** while on the home page.

### Closing soon — `/marketplace/ending-soon`

Cross-collection feed of auctions ending within **one hour** (`Presenter.ending_soon?/1`).

- Sort: closing soon, price asc/desc, newest
- Guest CTA to sign in and bid
- Listing cards show collection name, time remaining, and **High bidder** badge when you are winning
- **Auto-refresh:** every **45 seconds**

Query: `?sort=ending_soon|price_asc|price_desc|newest`

### Recent sales — `/marketplace/recent-sales`

Completed auctions (`status: sold`) across all hubs.

- Sort: newest (default), price high→low, price low→high
- Guest CTA explaining browse vs. sales history
- **Auto-refresh:** every **60 seconds**

Query: `?sort=newest|price_desc|price_asc`

### Character collection — `/marketplace/characters/:character_id`

OpenSea-style **collection hero**: banner, cover, stats (for sale, total sold, floor price), sell CTA, jump pills.

**Sub-nav tabs:**

| Tab | URL | Content |
|-----|-----|---------|
| For sale | default | Active listings grid + toolbar |
| Recently sold | `?tab=sold` | Character-scoped sales history |
| About | `?tab=about` | How auctions work for this collection |

**For sale toolbar:**

- Filter: All / Closing soon (`?filter=all|ending_soon`)
- Sort: closing soon, price, newest

Hero shows a **Closing soon (N)** jump pill when the collection has ending-soon listings.

**Async load:** client-side navigation shows a skeleton shimmer, then loads hub data via `{:load_character_page, …}`.

**Auto-refresh:** active listings every **45 seconds**; sold tab refreshes recent sales on the same interval.

Query: `?tab=sold|about`, `?sort=…`, `?filter=all|ending_soon`

### Listing detail — `/marketplace/characters/:character_id/listings/:auction_id`

**Purchase box** (sticky on desktop):

- Status banner, price, bid count, timer bar, ends-at label
- Trust strip (credits refunded if outbid)
- Bid form: amount input, +increment buttons, **Min bid**, **Max (balance)**, quick bid at minimum
- Credits shortage warning with link to `/forge`
- Max-bid hint when balance ≥ minimum
- Guest sign-in + Forge link
- Owner: manage in My activity, **Remove listing** (zero bids only)
- Share link with **Copy link** button

**Closed / sold states:** final price, sold-at time, links back to collection and recent sales.

**Related listings:** more active listings from the same collection.

**Mobile:** sticky bottom bid bar when you can bid.

**Auto-refresh:** every **30 seconds** ( **15 seconds** when `endingSoon`). Flashes on outbid or when the auction ends. Related listings update on refresh.

### My avatars — `/forge/collection`

Game-inventory style **bag** for everything you own. Updates live when generation completes (no manual refresh).

**Shortcuts bar:** Sell an avatar · Purchases · Sales · My activity — mirrors game-inventory → marketplace flows.

**Breadcrumbs:** `Home / Forge / My avatars`

| State | Pill | Action |
|-------|------|--------|
| Generating | Generating | View generation progress → batch page |
| Ready | Yours | **Sell** → `/marketplace/sell` |
| Listed | For sale | **View your listing** |

Summary line at top (e.g. “3 avatars · 1 for sale”). Forge nav tab **My avatars** stays highlighted on this page.

### My activity — `/marketplace/my`

**Journey map** at top: Forge → My avatars → Sell or Bid → Purchases / Sales.

**Stat row:** Selling count, Winning count, Purchases count, Credits available, Closing soon (when > 0).

**Tabs:** `?tab=selling|winning|purchases|sales|saved`

| Tab | Content |
|-----|---------|
| Selling | Your live listings; **Remove listing** on cards with zero bids |
| Winning | Auctions where you are high bidder (live bids only) |
| Purchases | Avatars you won — eBay-style purchase history; items also live in **My avatars** (`/forge/collection`) |
| Sales | Avatars you sold — credits deposited at settlement |
| Saved | Bookmarked active auctions |

**Listing detail (sold):** winners see **Open My avatars** + **Purchases**; sellers see **View in Sales** + credit confirmation.

**Wallet bar** (signed in): balance, Closing soon, Get credits, **My avatars**, My activity, Sell.

**Auto-refresh:** every **60 seconds**. Flashes when:

- You are outbid (credits returned)
- You receive a first bid on a listing you are selling

### Sell — `/marketplace/sell`

1. Credit balance hint + link to Forge
2. Choose collected instance (must have generated image, not already listed)
3. Starting price input + **popular price chips** (50 / 100 / 250 / 500)
4. **Match floor** chip/hint when the character hub has a floor price
5. Link to view that character’s marketplace
6. Listing summary (duration, refund-if-no-bids copy)
7. Submit → redirects to new listing detail

## Guest vs signed-in

| Feature | Guest | Signed in |
|---------|-------|-----------|
| Browse collections & listings | Yes | Yes |
| View recent sales | Yes | Yes |
| Place bids | No — sign-in CTA on listing | Yes |
| Wallet bar | Hidden | Shown |
| My activity / Sell tabs | Hidden (Sign in tab instead) | Shown |
| High bidder / Your listing badges | No | Yes (when applicable) |
| Featured forge banner on home | No | Yes |

## Listing & character cards

**Character cards** show:

- Portrait / preview image
- Category, name, listings label, floor price
- Badge: `N for sale` or `None listed yet`
- Badge: `N closing soon` when applicable

**Listing cards** show:

- Image, title, price label, bid count · time remaining (or sold-at for sales)
- Badges: **High bidder**, **Your listing**, **Closing soon** timer, **Sold**
- Winning variant uses green highlight + “Increase bid →” CTA
- Seller manage: **Remove listing** under card when zero bids

## Presenter labels

`AvatarBackend.Marketplace.Presenter` enriches auction and hub maps for UI and JSON:

| Field | Example |
|-------|---------|
| `statusLabel` | Live auction, Closing soon, Sold |
| `priceLabel` | Starts at 50 credits / High bid 120 credits |
| `timeRemainingLabel` | 23m left |
| `endsAtLabel` | Ends Wed 3:45 PM |
| `soldAtLabel` | Sold 2h ago |
| `endingSoon` | boolean (< 1 hour) |
| `listingsLabel` / `floorPriceLabel` | on hub browse cards |
| `bid_position` | `:winning` → “You're the high bidder”, `:owner` → “Your listing” |

Browse cards also include `endingSoonCount` per character (auctions in that hub ending within the hour).

## User flows

### Browse (public)

1. Open `/marketplace`.
2. Search, filter by category, or use quick links.
3. Open a character hub or listing.

### Bid (authenticated)

1. Open listing detail.
2. Enter bid ≥ minimum (or use Max / quick bid).
3. Credits escrow via ledger; previous high bidder refunded on outbid.
4. Stay on page — listing reloads in place after bid; polling keeps state fresh.

### Sell (authenticated)

1. Collect an avatar in the Forge (image must finish generating).
2. Go to `/marketplace/sell`.
3. Pick instance, set starting price (chips / match floor optional).
4. Auction runs for configured duration (default 7 days).

### Cancel (seller, before first bid)

- From **My activity** selling cards, or **listing detail** when you own the listing and `bidCount == 0`.
- API: `DELETE …/auctions/:id` (same rules).

### Settlement

`Marketplace.Settler` (enabled by default in dev/prod) finalizes ended auctions:

- Highest bid wins → ownership transfers, seller credited
- No bids → listing expires

Disable auto-settle in test: `config :avatar_backend, :marketplace_auto_settle, false`.

## LiveView refresh intervals

| Page | Interval | Notes |
|------|----------|-------|
| Home | 90s | Overview + browse characters |
| Closing soon | 45s | Full discover feed |
| Recent sales | 60s | Sold feed + sort preserved |
| Character (for sale) | 45s | Active listings; sold tab included |
| Listing detail | 30s / 15s | 15s when `endingSoon` |
| My activity | 60s | Selling + winning lists; outbid / new-bid flashes |

There is **no PubSub bid stream** yet — polling is the source of live updates on listing pages.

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
| `AvatarBackendWeb.MarketplaceLive` | Routes, `apply_action`, events, refresh timers |
| `AvatarBackendWeb.MarketplaceComponents` | UI components (nav, cards, forms, countdown hook) |
| `AvatarBackend.Marketplace` | Public API: browse, bid, sell, settle, overview |
| `AvatarBackend.Marketplace.Auction` | Listing struct + JSON map |
| `AvatarBackend.Marketplace.CharacterHub` | Per-character stats and browse cards |
| `AvatarBackendWeb.MarketplaceLiveSync` | PubSub subscribe + reload listing/my activity |
| `AvatarBackend.Marketplace.Broadcasts` | PubSub topics and bid/settle events |
| `AvatarBackend.Marketplace.Presenter` | Human labels and bid-position copy |
| `AvatarBackend.Marketplace.Settler` | GenServer auto-settlement |
| `AvatarBackend.Marketplace.Store` | Behaviour |
| `AvatarBackend.Marketplace.Store.InMemory` | Dev/test store |
| `AvatarBackend.Marketplace.Store.Firestore` | Production persistence |
| `AvatarBackend.Ledger` | Credits for bids |
| `AvatarBackend.Gacha.Registry` | Owned instance source of truth |

### LiveView events (selected)

| Event | Purpose |
|-------|---------|
| `place_bid` / `quick_bid` | Submit bid; reload listing in place |
| `adjust_bid` / `set_bid_max` | Bid amount helpers |
| `cancel_listing` | Seller cancel before first bid |
| `create_listing` | Start auction from sell form |
| `set_sell_price` / `set_sell_floor` | Sell form price chips |
| `search`, `filter_category`, `browse_sort`, `sort`, `filter_listings` | URL-patched filters |

## HTTP API

JSON clients use the same domain layer as LiveView. Full reference: **[Marketplace API](marketplace-api.md)** (errors, query params, OpenAPI plan).

Responses include presenter-enriched fields where `Auction.to_map/1` is used.

### Public

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/marketplace` | Overview: counts, ending soon preview, recent sales preview |
| GET | `/api/marketplace/browse` | Character hub cards (`?category=`) |
| GET | `/api/marketplace/discover` | Cross-character listings (`?sort=`, `?endingSoon=`) |
| GET | `/api/marketplace/recent-sales` | Completed sales feed (`?limit=`) |
| GET | `/api/marketplace/characters` | All hub metadata |
| GET | `/api/marketplace/characters/:id` | Hub + active auctions |
| GET | `/api/marketplace/characters/:id/auctions` | Listings for character |
| GET | `/api/marketplace/characters/:id/auctions/:id` | Listing detail |

### Authenticated

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/marketplace/my-auctions` | Your active listings |
| GET | `/api/marketplace/my-bids` | Auctions where you are the high bidder |
| GET | `/api/marketplace/sellable` | Collected instances you can list |
| POST | `/api/marketplace/auctions` | Create listing |
| POST | `.../auctions/:id/bids` | Place bid |
| DELETE | `.../auctions/:id` | Cancel your listing (no bids) |
| POST | `.../auctions/:id/settle` | Manual settle (if auto-settle off) |

All authenticated routes require `Authorization: Bearer <Firebase ID token>`.

### Example: browse

```sh
curl http://localhost:4000/api/marketplace
curl http://localhost:4000/api/marketplace/browse
curl "http://localhost:4000/api/marketplace/browse?category=netrunners"
curl "http://localhost:4000/api/marketplace/discover?endingSoon=true&sort=ending_soon"
curl http://localhost:4000/api/marketplace/recent-sales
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
| Cancel | Seller only, `bid_count == 0`, listing still active |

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

Default dev balance is configured in `config.exs` (`initial_credits`, `credits_limit`). The LiveView wallet bar and sell page surface balance; insufficient bids link users to `/forge`.

## Configuration

| Variable / config | Default | Purpose |
|-------------------|---------|---------|
| `marketplace_auction_duration_seconds` | `604800` (7d) | New listing length |
| `marketplace_bid_increment` | `1` | Minimum bid step |
| `marketplace_auto_settle` | `true` | Background settlement GenServer |
| Prod store | Firestore | `AvatarBackend.Marketplace.Store.Firestore` |

Test config uses shorter auctions and in-memory store.

LiveView refresh intervals are module attributes in `MarketplaceLive` (not application env) — see table above if you change polling behavior.

## Testing

```sh
cd backend && mix test test/marketplace_test.exs
cd backend && mix test test/marketplace*
```

Marketplace tests use in-memory store and file ledger; they do not require Firestore. They cover auction creation, bids, settlement, browse merge, seller cancel, and inventory rules.

Manual UX checks (recommended after UI changes):

1. Guest browse home → collection → listing (sign-in CTAs visible)
2. Sign in → bid → outbid flash on listing or My activity refresh
3. Sell flow with price chips and floor match
4. Cancel listing with zero bids from My activity and listing detail
5. Closing soon and recent sales sorts via URL params

## Known limitations

These are intentional gaps in the current release. See [Roadmap](roadmap.md) for priority and [ADR 001](decisions/001-marketplace-polling-vs-pubsub.md) for the polling-first decision.

| Feature | Status | Roadmap |
|---------|--------|---------|
| Real-time bid PubSub | Shipped — LiveView subscribes; polling fallback on timers | [LiveView realtime](architecture/liveview-realtime.md) |
| Saved listings (UI + API) | Shipped — LiveView toggle + `GET /my-saved` + `POST …/saved` | [Marketplace API](marketplace-api.md) |
| Saved listing email/push alerts | Not implemented | [Roadmap — Saved listing alerts](roadmap.md#marketplace--next) |
| Price history (table + API) | Shipped — About tab + `GET …/price-history` | [Marketplace API](marketplace-api.md) |
| Price history charts (visual) | Table only; chart UI planned | [Roadmap](roadmap.md#marketplace--next) |
| Client-side live countdown | Shipped — `MarketplaceCountdown` JS hook on listing detail | [LiveView realtime](architecture/liveview-realtime.md) |
| LiveView tests | Shipped — `marketplace_live_test.exs` + layout smoke tests | [Contributing — Testing](contributing.md#testing) |

## Related

- [Architecture — LiveView realtime](architecture/liveview-realtime.md) — why polling before PubSub
- [Roadmap](roadmap.md) — planned marketplace and platform work
- [Contributing](contributing.md) — pick up Next items, PR checklist
- [Gacha system](gacha-system.md) — how instances are minted; forge banner on marketplace home
- [Gacha content](gacha-content.md) — character catalog that defines hubs
- [Authentication](authentication.md) — bids and listings require sign-in / bearer token
- [Marketplace API](marketplace-api.md) — JSON reference for integrators
- [Architecture — Domain model](architecture/domain-model.md) — credits and ownership
- [Production](production.md) — Firestore deploy
