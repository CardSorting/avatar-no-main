# Marketplace

Character-centric auction marketplace for owned gacha avatars. Listings live under **base character hubs** (e.g. all Cipher Nine auctions share one collection page) — not per-user storefronts.

The LiveView UI follows familiar patterns from **OpenSea** (collection browse), **eBay** (closing soon / my bids), and **game item markets** (sell from inventory). Public users can browse, search, and view sales. Signed-in users bid with credits, track activity, and list collected instances.

## Design principles

| Principle | How it shows up |
|-----------|-----------------|
| **Collections first** | Browse by character hub, not seller profile |
| **Urgency without noise** | “Closing soon” is a first-class destination with badges and counts |
| **Approachable for guests** | Browse, recent sales, and listing detail are public; sign-in CTAs are contextual |
| **Inventory first** | **My avatars** is the bag; marketplace is where you sell, bid, and track receipts |
| **Credits are safe** | Bid escrow at place-bid time; instant outbid refunds; no double-charge at settlement |
| **Polling + PubSub** | PubSub for bids, outbid, win/sell, and inventory; polling as fallback refresh |
| **Saved listings** | Bookmark auctions on listing detail; My activity → Saved tab |
| **Human labels everywhere** | `Presenter` enriches API and UI maps with friendly copy |
| **Ownership on win** | Settlement transfers `owner_uid` in Registry; buyer notified via PubSub |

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
│  Mobile bottom nav: Browse | Soon | Avatars | Activity | Sell│
└─────────────────────────────────────────────────────────────┘
```

| Element | Role |
|---------|------|
| **Site header** | Global wayfinding — **My avatars** always one click away when signed in |
| **Top tabs** | Primary section switcher; closing-soon tab shows live count badge |
| **My avatars tab** | Shortcut to `/forge/collection` (inventory / sell-from-bag) |
| **Breadcrumbs** | `All collections → …` on marketplace sub-pages; `Home / Forge / My avatars` on collection |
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
2. **Guest** quick start (Forge → browse or closing soon → sign in → My avatars)
3. **Signed-in getting started** when you have no avatars yet (Forge → My avatars → sell or bid)
4. **Inventory quick bar** when you own avatars — summary, My avatars, Sell (live-updates on win/sell/generate)
5. Collapsible “How the marketplace works” (4 steps)
6. Urgency banner when auctions end within the hour
7. **Closing soon** preview grid + “View all”
8. **Collections with listings** grid
9. **Browse collections** with search, category chips, view/sort filters
10. **Recent sales** preview + “View all”
11. Footer FAQ accordion

Signed-in users on the home page subscribe to `marketplace:user:<uid>` for live inventory bar updates.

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
- Trust strip (credits held when you bid; refunded if outbid; avatar moves to My avatars on win)
- Bid form: amount input, +increment buttons, **Min bid**, **Max (balance)**, quick bid at minimum
- Credits shortage warning with link to `/forge`
- Max-bid hint when balance ≥ minimum
- Guest sign-in + Forge link
- Owner: manage in My activity, **Remove listing** (zero bids only)
- Share link with **Copy link** button

**Closed / sold states:**

| Role | UI |
|------|-----|
| **Winner** | “Open My avatars” + “View in Purchases” |
| **Seller** | “View in Sales” + credit confirmation + “List another avatar” |
| **Everyone else** | Browse collection, recent sales, all collections |

Final price, sold-at time, and links back to collection hub.

**Related listings:** more active listings from the same collection.

**Mobile:** sticky bottom bid bar when you can bid.

**Auto-refresh:** every **30 seconds** ( **15 seconds** when `endingSoon`). **PubSub** on `marketplace:auction:<id>` and `marketplace:user:<uid>` for bid/outbid/settle flashes. Related listings update on refresh.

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

**Purchase cards:** “View auction details” + secondary **Open in My avatars** link (eBay-style dual action).

**Auto-refresh:** every **60 seconds**. **PubSub** on `marketplace:user:<uid>`. Flashes when:

- You are outbid (credits returned; winning-count badge updates)
- You receive a first bid on a listing you are selling
- You win (`collectible_acquired`) or sell (`collectible_sold`)
- You cancel a listing (`listing_cancelled`)

### Sell — `/marketplace/sell`

1. Credit balance hint + link to Forge / My avatars
2. Choose collected instance (must have generated image, not already listed)
3. **Pre-select** via `?item=<collectibleId>` (linked from My avatars cards)
4. Starting price input + **popular price chips** (50 / 100 / 250 / 500)
5. **Match floor** chip/hint when the character hub has a floor price
6. Link to view that character’s marketplace
7. Listing summary (duration, refund-if-no-bids copy)
8. Submit → redirects to new listing detail

## Guest vs signed-in

| Feature | Guest | Signed in |
|---------|-------|-----------|
| Browse collections & listings | Yes | Yes |
| View recent sales | Yes | Yes |
| Place bids | No — sign-in CTA on listing | Yes |
| Wallet bar | Hidden | Shown |
| Inventory quick bar / getting started | Hidden | Shown when applicable |
| My activity / Sell / My avatars tabs | Hidden (Sign in tab instead) | Shown |
| Tab badges (inventory / winning bids) | No | Yes |
| High bidder / Your listing badges | No | Yes (when applicable) |
| Featured forge banner on home | No | Yes |
| Site header **My avatars** link | Hidden | Shown |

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
- Purchase variant: **You won** badge + **Open in My avatars** secondary link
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
| `bid_position` | `:winning`, `:owner`, `:won`, `:sold_as_seller` → contextual copy |
| `inventory_listing_status_label` | `generating` / `owned` / `listed` on collection items |
| `inventory_summary_label` | One-line bag summary (“3 avatars · 1 for sale”) |

Browse cards also include `endingSoonCount` per character (auctions in that hub ending within the hour).

## User flows

### Browse (public)

1. Open `/marketplace`.
2. Search, filter by category, or use quick links.
3. Open a character hub or listing.

### Collect (authenticated)

1. Open a pack in the Forge.
2. Watch generation at `/batches/:id`.
3. Avatar appears in **My avatars** when ready (`listingStatus: generating` → `owned`).
4. LiveView refreshes collection without reload (`pull_collected` on `gacha:activity`).

### Bid (authenticated)

1. Open listing detail.
2. Enter bid ≥ minimum (or use Max / quick bid).
3. Credits **escrowed at bid time** (`marketplace_bid` ledger entry → `sys:revenue`); previous high bidder refunded on outbid.
4. Winning-count badge updates immediately; listing reloads in place; PubSub + polling keep state fresh.

### Win (authenticated)

1. Auction settles (`Marketplace.Settler` or manual settle).
2. Escrow transfers to seller (`marketplace_sale`); **no second debit** from buyer.
3. `Registry.transfer_ownership/3` moves `inst_*` to buyer.
4. PubSub: buyer `collectible_acquired`, seller `collectible_sold`.
5. Avatar in **My avatars** + **Purchases** tab; seller sees **Sales** + credits.

### Sell (authenticated)

1. Collect an avatar in the Forge (image must finish generating).
2. Go to `/marketplace/sell` (or **Sell** from My avatars card).
3. Pick instance (`?item=` optional), set starting price (chips / match floor optional).
4. Auction runs for configured duration (default 7 days).

### Cancel (seller, before first bid)

- From **My activity** selling cards, or **listing detail** when you own the listing and `bidCount == 0`.
- API: `DELETE …/auctions/:id` (same rules).

### Settlement

`Marketplace.Settler` (enabled by default in dev/prod) finalizes ended auctions:

- Highest bid wins → escrow to seller, `Registry.transfer_ownership/3`, auction `sold`
- No bids → listing `expired` (no credit movement)

Disable auto-settle in test: `config :avatar_backend, :marketplace_auto_settle, false`.

## LiveView refresh and PubSub

### Polling intervals

| Page | Interval | Notes |
|------|----------|-------|
| Home | 90s | Overview + browse characters |
| Closing soon | 45s | Full discover feed |
| Recent sales | 60s | Sold feed + sort preserved |
| Character (for sale) | 45s | Active listings; sold tab included |
| Listing detail | 30s / 15s | 15s when `endingSoon` |
| My activity | 60s | Selling + winning + purchases + sales |

### PubSub topics

| Topic | Events | Subscribers |
|-------|--------|-------------|
| `marketplace:auction:<id>` | `bid_placed`, `settled`, `cancelled` | Listing detail |
| `marketplace:user:<uid>` | `outbid`, `listing_first_bid`, `collectible_acquired`, `collectible_sold`, `listing_cancelled` | My activity, Sell, Marketplace home, Forge |
| `gacha:activity` | `pull_collected` | Forge, Landing, Marketplace home (inventory bar) |

`MarketplaceLiveSync` and `GachaLiveSync` handle reloads, flashes, and inventory/collection assign updates.

→ [LiveView realtime](architecture/liveview-realtime.md)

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

### Inventory API (`list_collection/1`)

`Marketplace.list_collection/1` and `collection_summary/1` power My avatars and the JSON `GET /api/marketplace/collection` endpoint. Items come from `Registry.list_inventory/1` (pending + collected), annotated with marketplace listing state.

| `listingStatus` | Meaning |
|-----------------|---------|
| `generating` | Batch still rendering — includes `batchId`, `batchPath` |
| `owned` | Ready in bag, not listed |
| `listed` | Active auction — includes `auctionId`, `listingPath` |

## Elixir modules

| Module | Role |
|--------|------|
| `AvatarBackendWeb.MarketplaceLive` | Routes, `apply_action`, events, refresh timers |
| `AvatarBackendWeb.MarketplaceComponents` | UI components (nav, cards, forms, countdown hook, journey map) |
| `AvatarBackendWeb.ForgeLive` | My avatars collection tab; subscribes to marketplace user events |
| `AvatarBackend.Marketplace` | Public API: browse, bid, sell, settle, overview, collection, purchases, sales |
| `AvatarBackend.Marketplace.Auction` | Listing struct + JSON map |
| `AvatarBackend.Marketplace.CharacterHub` | Per-character stats and browse cards |
| `AvatarBackendWeb.MarketplaceLiveSync` | PubSub subscribe + reload listing/activity/inventory |
| `AvatarBackendWeb.GachaLiveSync` | Gacha PubSub + owner collection refresh on `pull_collected` |
| `AvatarBackend.Marketplace.Broadcasts` | PubSub topics and bid/settle/ownership events |
| `AvatarBackend.Marketplace.Presenter` | Human labels, bid-position, inventory copy |
| `AvatarBackend.Marketplace.Settler` | GenServer auto-settlement |
| `AvatarBackend.Marketplace.SavedListings` | Bookmarked auctions |
| `AvatarBackend.Marketplace.PriceHistory` | Sale snapshots per character hub |
| `AvatarBackend.Marketplace.Store` | Behaviour |
| `AvatarBackend.Marketplace.Store.InMemory` | Dev/test store |
| `AvatarBackend.Marketplace.Store.Firestore` | Production persistence |
| `AvatarBackend.Ledger` | Credits for bid escrow and settlement |
| `AvatarBackend.Gacha.Registry` | Owned instance source of truth (`list_inventory/1`, `transfer_ownership/3`) |
| `AvatarBackend.Gacha` | `collection/1` delegates to marketplace inventory for signed-in users |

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

JSON clients use the same domain layer as LiveView. Full reference: **[Marketplace API](marketplace-api.md)** (errors, query params, OpenAPI).

OpenAPI: `GET /api/marketplace/openapi` → `priv/schemas/marketplace-api.openapi.json`.

Responses include presenter-enriched fields where `Auction.to_map/1` is used.

### Public

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/marketplace/openapi` | OpenAPI 3.1 document |
| GET | `/api/marketplace` | Overview: counts, ending soon preview, recent sales preview |
| GET | `/api/marketplace/browse` | Character hub cards (`?category=`) |
| GET | `/api/marketplace/discover` | Cross-character listings (`?sort=`, `?endingSoon=`) |
| GET | `/api/marketplace/recent-sales` | Completed sales feed (`?limit=`) |
| GET | `/api/marketplace/characters` | All hub metadata |
| GET | `/api/marketplace/characters/:id` | Hub + active auctions |
| GET | `/api/marketplace/characters/:id/auctions` | Listings for character |
| GET | `/api/marketplace/characters/:id/auctions/:id` | Listing detail |
| GET | `/api/marketplace/characters/:id/price-history` | Sale + floor snapshots (`?limit=`) |

### Authenticated

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/marketplace/collection` | Full inventory (My avatars) + summary |
| GET | `/api/marketplace/my-auctions` | Your active listings |
| GET | `/api/marketplace/my-bids` | Auctions where you are the high bidder |
| GET | `/api/marketplace/my-purchases` | Won auctions (purchase history) |
| GET | `/api/marketplace/my-sales` | Sold auctions (sales history) |
| GET | `/api/marketplace/my-saved` | Bookmarked active listings |
| GET | `/api/marketplace/sellable` | Collected instances you can list |
| POST | `/api/marketplace/auctions` | Create listing |
| POST | `.../auctions/:id/bids` | Place bid |
| POST | `.../auctions/:id/saved` | Toggle saved bookmark |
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
| Escrow | Debit on bid → `sys:revenue`; not charged again at settlement |
| Outbid | Previous high bidder refunded from escrow when a higher bid is placed |
| Win | Escrow transferred to seller; ownership via `Registry.transfer_ownership/3` |
| Cancel | Seller only, `bid_count == 0`, listing still active |
| Rate limit | 15 bids/min per user (`:rate_limited` → **429**) |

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

Bids **escrow** credits at place-bid time — they are not held only in memory.

| Ledger entry type | When |
|-------------------|------|
| `marketplace_bid` | Bid placed (debit bidder → `sys:revenue`) |
| `marketplace_sale` | Settlement (credit seller from escrow) |
| (refund) | Outbid (credit previous high bidder) |

| Environment | Store |
|-------------|-------|
| Dev / test | `Ledger.Store.File` under `LEDGER_DATA_DIR` |
| Production | `Ledger.Store.Firestore` |

Default dev balance is configured in `config.exs` (`initial_credits`, `credits_limit`). The LiveView wallet bar and sell page surface balance; insufficient bids link users to `/forge`.

→ [ADR 003 — credits escrow](decisions/003-credits-escrow-for-bids.md)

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
cd backend && mix test test/marketplace*
cd backend && mix test test/forge_live_test.exs
cd backend && mix test
```

**242+** ExUnit tests. Marketplace tests use in-memory store and file ledger; they do not require Firestore. Coverage includes:

- Auction creation, bid escrow, settlement, ownership transfer
- `list_collection`, `collection_summary`, generating/owned/listed states
- Purchases and sales history APIs
- PubSub broadcasts (`collectible_acquired`, `collectible_sold`, outbid)
- LiveView: my activity tabs, inventory bar, getting started, bid flow, forge collection live refresh

Manual UX checks (recommended after UI changes):

1. Guest browse home → collection → listing (sign-in CTAs visible)
2. Signed-in with no avatars → getting started guide on marketplace home
3. Forge pull → My avatars shows generating → live refresh when image ready
4. Sign in → bid → winning badge updates → outbid flash
5. Win auction → My avatars + Purchases; sell → Sales + credits
6. Sell flow with `?item=` preselect, price chips, floor match
7. Cancel listing with zero bids from My activity and listing detail
8. Closing soon and recent sales sorts via URL params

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
| LiveView tests | Shipped — `marketplace_live_test.exs`, `forge_live_test.exs`, layout smoke tests | [Contributing — Testing](contributing.md#testing) |
| Inventory / ownership UX | Shipped — My avatars hub, bid escrow, settlement transfer, Purchases/Sales tabs | This guide |
| Ownership transfer on settle | Shipped — `Registry.transfer_ownership/3` + PubSub inventory events | [Domain model](architecture/domain-model.md) |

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
