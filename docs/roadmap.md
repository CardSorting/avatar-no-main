# Roadmap

Continued direction for Galx after the marketplace LiveView UX pass. Items are grouped by priority and area. Status labels:

| Status | Meaning |
|--------|---------|
| **Done** | Shipped in the current tree |
| **Next** | Highest-value follow-ups; good default pick for contributors |
| **Planned** | Agreed direction, not started |
| **Exploring** | Needs design or spike before implementation |

See [Contributing](contributing.md) for how to pick up work and open PRs.

## Milestones

Rough sequencing for contributors — not hard release dates.

| Milestone | Theme | Key deliverables | Status |
|-----------|-------|------------------|--------|
| **M0** | Marketplace UX foundation | Browse, closing soon, recent sales, my activity, sell, polling, presenter labels | **Done** |
| **M1** | Marketplace realtime & quality | PubSub bids, LiveView tests, client countdown hook | **Done** (17+ LiveView tests) |
| **M2** | Content completeness | All 9 character portraits; rotation exhaustion copy | **Done** |
| **M3** | Integrator & ops | Marketplace OpenAPI, CI on PR, Firestore staging soak | In progress (CI + OpenAPI done) |
| **M4** | Engagement & growth | Saved listings, email/push watchlist, price history | In progress (saved listings + price history shipped) |

M1 and M2 can proceed in parallel (different skill sets: Elixir LiveView vs. art/catalog).

---

## Current baseline (Done)

What the app does today — documented in detail in the linked guides.

### Gacha & Forge

- All **9** character reference portraits in `priv/gacha/media/`
- Sealed booster cases per character (default 2,160 pulls)
- Featured banner rotation (3 characters per cycle)
- Watchlist with **in-app** notifications when saved characters return to the banner
- Rotation exhaustion copy when featured cases empty but off-banner stock remains (`offRotationSlots` in banner payload)
- PubSub live updates for rotation banner and community pull feed on Landing / Forge / Marketplace home
- Batch reveal at `/batches/:id`

→ [Gacha system](gacha-system.md)

### Marketplace

- OpenSea-style collection browse, eBay-style closing soon / my activity, game-market **sell-from-inventory**
- **My avatars** hub (`/forge/collection`) — generating, owned, listed states; live refresh on pack complete
- **Inventory-first navigation** — site header, tab badges, mobile Avatars/Activity, journey map
- **Purchases / Sales** tabs — eBay-style receipts; dual links to My avatars on purchase cards
- **Bid escrow** — credits held at bid time; ownership transfers on settle via `Registry.transfer_ownership/3`
- PubSub: bids, outbid, `collectible_acquired`, `collectible_sold`, `listing_cancelled`
- Public browse: home, closing soon, recent sales, collection hubs, listing detail
- Signed-in: bid with credits, my activity (selling / winning / purchases / sales / **saved**), sell, seller cancel
- **Saved listings** — bookmark active auctions; My activity → Saved
- Polling fallback (90s / 60s / 45s / 30s / 15s by page) + PubSub for instant updates
- Presenter-enriched human labels across UI and JSON
- Per-character **price history** on collection About tab + API
- **Collection API** — `GET /api/marketplace/collection`, `/my-purchases`, `/my-sales`
- **Bid rate limiting** (15 bids/min per user) on domain + API
- Domain + LiveView tests for auctions, bids, escrow, settlement, ownership, inventory

→ [Marketplace](marketplace.md)

### Platform

- Firebase auth (browser session + bearer API)
- Draft legal pages at `/legal/terms`, `/legal/privacy`, `/legal/marketplace`
- File-backed gacha registry/watchlist; in-memory dev marketplace/batches; Firestore prod path for batches, ledger, marketplace
- **242+** ExUnit tests; OpenAPI for batches and marketplace

→ [Development](development.md), [Authentication](authentication.md), [Marketplace API](marketplace-api.md)

---

## Marketplace — Next

These items directly extend the current UX strategy and are called out in [Known limitations](marketplace.md#known-limitations).

| Item | Status | Notes |
|------|--------|-------|
| **Real-time bid updates (PubSub)** | Done | `Marketplace.Broadcasts` + `MarketplaceLiveSync`; topics `marketplace:auction:*`, `marketplace:user:*` |
| **Client-side countdown timers** | Done | `MarketplaceCountdown` hook in `priv/static/assets/marketplace.js` |
| **Saved listings / watchlist** | Done | `Marketplace.SavedListings` + Save button on listing detail; My activity → Saved tab |
| **Saved listing alerts (email/push)** | Planned | Ending-soon / outbid push beyond in-app PubSub flashes |
| **LiveView test suite** | Done | `marketplace_live_test.exs`, `forge_live_test.exs`, layout smoke tests |
| **Inventory / ownership UX** | Done | My avatars hub, bid escrow, settlement transfer, Purchases/Sales |
| **Price history & charts** | Done (v1) | `PriceHistory` store + collection About tab table + `GET …/price-history` API |
| **Buy-now / fixed price** | Exploring | Today is auction-only; evaluate vs. credits escrow model |
| **Collection offers** | Exploring | Bulk bid or offer on any listing in a hub — not in domain model |

### Suggested implementation order

```mermaid
flowchart LR
  A[PubSub bid events] --> B[LiveView subscribe on listing + my]
  B --> C[Client countdown hook]
  C --> D[Saved listings watchlist]
  D --> E[Price history store]
```

1. ~~**PubSub**~~ — shipped; polling remains as fallback on listing/my pages
2. ~~**LiveView tests**~~ — sell flow, my-activity PubSub, saved listings
3. ~~**Countdown hook**~~ — shipped (`marketplace.js` + `MarketplaceCountdown` hook)
4. ~~**Saved listings**~~ — file-backed store + My activity Saved tab
5. ~~**Price history**~~ — file-backed snapshots on settle; charts/Firestore rollups optional follow-up

### Technical sketch — PubSub bids (shipped)

Implemented in `AvatarBackend.Marketplace.Broadcasts` and `AvatarBackendWeb.MarketplaceLiveSync`.

```text
Marketplace.place_bid/4
  └─► Marketplace.Broadcasts.bid_placed(auction_map)
        └─► Events.broadcast("marketplace:auction:<id>", "bid_placed", %{auction: ...})

MarketplaceLive (listing action, connected only)
  └─► Events.subscribe("marketplace:auction:<id>")
  └─► handle_info %Broadcast{event: "bid_placed"} → reload listing, flash if outbid
  └─► handle_info %Broadcast{event: "settled"} → show sold state
```

| Event | When | Subscribers |
|-------|------|-------------|
| `bid_placed` | Successful bid | Listing detail, optional my-activity |
| `outbid` | Previous high bidder displaced | User topic or listing (TBD) |
| `settled` | Auction ended | Listing detail, collection hub refresh |

**ADR:** [001 — polling vs PubSub](decisions/001-marketplace-polling-vs-pubsub.md)

Keep polling until PubSub coverage is tested; then reduce intervals or remove redundant timers.

---

## Gacha & Forge — Next

| Item | Status | Notes |
|------|--------|-------|
| **Missing character portraits** | Done | All **9 of 9** characters have dedicated PNGs in `priv/gacha/media/` |
| **Email / push watchlist alerts** | Planned | In-app banner only today; needs notification provider + user prefs |
| **`gacha:activity` Phoenix Channel** | Planned | Optional mobile/API client for live pull feed without LiveView |
| **Rotation exhaustion UX** | Done | Off-banner stock counts in banner payload; Forge pull label/error + All cases FAQ link |
| **Pull analytics** | Exploring | Per-character sell-through, variation distribution dashboards |

### Portrait backlog

| Character | Category | Portrait |
|-----------|----------|----------|
| Cipher Nine | netrunners | Done |
| Neon Runner | voidseekers | Done |
| Crimson Blade | ronin | Done |
| Relay Wisp | netrunners | Done |
| Signal Ghost | netrunners | Done |
| Ash Morrow | ronin | Done |
| Ember Veil | ronin | Done |
| Null Tide | voidseekers | Done |
| Holo Anchor | voidseekers | Done |

Contributing portraits: [Gacha content](gacha-content.md) — no Elixir required.

---

## API & Integrations — Planned

| Item | Status | Notes |
|------|--------|-------|
| **Marketplace OpenAPI document** | Done | `GET /api/marketplace/openapi` — [marketplace-api.md](marketplace-api.md#openapi) |
| **Firestore staging guide** | Done | [production.md](production.md#staging-validation-roadmap-m3) |
| **Webhook on auction settled** | Exploring | For external indexers or Discord bots |
| **Pagination cursors** | Planned | Discover and recent-sales use limits; add stable cursors for large catalogs |
| **Rate limiting on bid POST** | Done | `RateLimiter.allow(uid, :bid)` — 15 bids/min per user; 429 on API |

---

## Platform & Production — Planned

| Item | Status | Notes |
|------|--------|-------|
| **CI pipeline** | Done | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — see [CI guide](ci.md) |
| **Firestore marketplace in staging** | Planned | Dev uses `Store.InMemory`; validate Firestore adapter under load |
| **Legal / policy pages** | Done | `/legal/terms`, `/legal/privacy`, `/legal/marketplace` — draft copy in [legal.md](legal.md) |
| **Observability** | Exploring | Structured logs for bid/settle; health check extensions |
| **Credit purchase flow** | Exploring | Today credits come from forge/game loop; no Stripe checkout in tree |

---

## Documentation — Ongoing

| Item | Status | Notes |
|------|--------|-------|
| **Contributing guide** | Done | [contributing.md](contributing.md) |
| **Roadmap** | Done | This file |
| **LiveView architecture diagram** | Done | [architecture/liveview-realtime.md](architecture/liveview-realtime.md) |
| **ADR / decision log** | Started | [decisions/](decisions/README.md) — 001 polling, 002 hubs, 003 escrow |
| **CI documentation** | Done | [ci.md](ci.md) |
| **Production guide** | Done | [production.md](production.md) |
| **Marketplace API reference** | Done | [marketplace-api.md](marketplace-api.md) |
| **Domain model** | Done | [architecture/domain-model.md](architecture/domain-model.md) |
| **Portrait contribution guide** | Done | [gacha-content.md](gacha-content.md#portrait-contribution-guide) + GitHub issue template |
| **Security guide** | Done | [security.md](security.md) |
| **Legal pages** | Done | [legal.md](legal.md) — LiveView routes + footer links |

---

## How to claim roadmap work

1. Open an issue or comment on an existing one describing which **Next** item you want (or propose a small slice of a **Planned** item).
2. Read the linked feature doc and [Contributing](contributing.md) conventions.
3. For marketplace UI, align with [design principles](marketplace.md#design-principles) — collections-first, guest-friendly, credits safety.
4. Ship with tests + doc updates; move the item toward **Done** in your PR description.

**Good starter issues:**

- Saved-listing ending-soon email/push alerts
- Price history charts (visualize existing snapshots)
- Rate limiting on marketplace bid POST

**Please coordinate before starting:**

- Buy-now / offers (domain model change)
- Credit purchase / Stripe (payments + compliance)
- Firestore schema migrations

---

## Changelog

Major shipped milestones are also tracked in [.wiki/changelog.md](../.wiki/changelog.md).

When you complete a roadmap item, update:

1. This file (status → **Done**, move to baseline or remove from Planned)
2. The relevant feature guide ([Marketplace](marketplace.md), [Gacha system](gacha-system.md), …)
3. [Known limitations](marketplace.md#known-limitations) if applicable

---

## Related

- [Contributing](contributing.md) — workflow, conventions, PR checklist
- [Marketplace](marketplace.md) — current UX and API
- [Gacha content](gacha-content.md) — portrait and catalog work
- [Development](development.md) — local setup and QA
- [Architecture decisions](decisions/README.md) — ADR index
- [LiveView realtime](architecture/liveview-realtime.md) — PubSub vs polling
- [CI](ci.md) — GitHub Actions
- [Security](security.md)
- [Legal (planned)](legal.md)
