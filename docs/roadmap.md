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
| **M1** | Marketplace realtime & quality | PubSub bids, LiveView tests, client countdown hook | In progress (PubSub + countdown shipped) |
| **M2** | Content completeness | All 9 character portraits; rotation exhaustion copy | **Next** |
| **M3** | Integrator & ops | Marketplace OpenAPI, CI on PR, Firestore staging soak | In progress (CI + OpenAPI done) |
| **M4** | Engagement & growth | Saved listings, email/push watchlist, price history | Planned |

M1 and M2 can proceed in parallel (different skill sets: Elixir LiveView vs. art/catalog).

---

## Current baseline (Done)

What the app does today — documented in detail in the linked guides.

### Gacha & Forge

- Sealed booster cases per character (default 2,160 pulls)
- Featured banner rotation (3 characters per cycle)
- Watchlist with **in-app** notifications when saved characters return to the banner
- PubSub live updates for rotation banner and community pull feed on Landing / Forge / Marketplace home
- Batch reveal at `/batches/:id`

→ [Gacha system](gacha-system.md)

### Marketplace

- OpenSea-style collection browse, eBay-style closing soon / my activity, game-market sell-from-inventory
- Public browse: home, closing soon, recent sales, collection hubs, listing detail
- Signed-in: bid with credits, my activity, sell, seller cancel (zero bids)
- Polling-based live refresh (90s / 60s / 45s / 30s / 15s by page)
- Presenter-enriched human labels across UI and JSON
- Domain tests for auctions, bids, settlement, browse

→ [Marketplace](marketplace.md)

### Platform

- Firebase auth (browser session + bearer API)
- File-backed gacha registry/watchlist; in-memory dev marketplace/batches; Firestore prod path for batches, ledger, marketplace
- **199** ExUnit tests; OpenAPI for batches and marketplace

→ [Development](development.md), [Authentication](authentication.md), [Marketplace API](marketplace-api.md)

---

## Marketplace — Next

These items directly extend the current UX strategy and are called out in [Known limitations](marketplace.md#known-limitations).

| Item | Status | Notes |
|------|--------|-------|
| **Real-time bid updates (PubSub)** | Done | `Marketplace.Broadcasts` + `MarketplaceLiveSync`; topics `marketplace:auction:*`, `marketplace:user:*` |
| **Client-side countdown timers** | Done | `MarketplaceCountdown` hook in `priv/static/assets/marketplace.js` |
| **Saved listings / watchlist** | Planned | Save auctions; notify when outbid or ending soon |
| **LiveView test suite** | Started | `test/marketplace_live_test.exs` (5 tests) |
| **Price history & charts** | Planned | Per-character floor over time; needs persisted sale snapshots beyond current recent-sales feed |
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
2. **LiveView tests** — expand beyond guest mount smoke tests
3. ~~**Countdown hook**~~ — shipped (`marketplace.js` + `MarketplaceCountdown` hook)
4. **Watchlist** — new store fields + my-activity tab
5. **Price history** — Firestore aggregation or nightly rollups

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
| **Missing character portraits** | Next | **3 of 9** characters have PNGs in `priv/gacha/media/`. Pulls fail without reference image. See table below. |
| **Email / push watchlist alerts** | Planned | In-app banner only today; needs notification provider + user prefs |
| **`gacha:activity` Phoenix Channel** | Planned | Optional mobile/API client for live pull feed without LiveView |
| **Rotation exhaustion UX** | Planned | Clearer copy when featured set is sold out but other cases remain |
| **Pull analytics** | Exploring | Per-character sell-through, variation distribution dashboards |

### Portrait backlog

| Character | Category | Portrait |
|-----------|----------|----------|
| Cipher Nine | netrunners | Done |
| Neon Runner | voidseekers | Done |
| Crimson Blade | ronin | Done |
| Relay Wisp | netrunners | **Missing** |
| Signal Ghost | netrunners | **Missing** |
| Ash Morrow | ronin | **Missing** |
| Ember Veil | ronin | **Missing** |
| Null Tide | voidseekers | **Missing** |
| Holo Anchor | voidseekers | **Missing** |

Contributing portraits: [Gacha content](gacha-content.md) — no Elixir required.

---

## API & Integrations — Planned

| Item | Status | Notes |
|------|--------|-------|
| **Marketplace OpenAPI document** | Done | `GET /api/marketplace/openapi` — [marketplace-api.md](marketplace-api.md#openapi) |
| **Firestore staging guide** | Done | [production.md](production.md#staging-validation-roadmap-m3) |
| **Webhook on auction settled** | Exploring | For external indexers or Discord bots |
| **Pagination cursors** | Planned | Discover and recent-sales use limits; add stable cursors for large catalogs |
| **Rate limiting on bid POST** | Planned | Request limits exist elsewhere; extend to bid endpoints |

---

## Platform & Production — Planned

| Item | Status | Notes |
|------|--------|-------|
| **CI pipeline** | Done | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — see [CI guide](ci.md) |
| **Firestore marketplace in staging** | Planned | Dev uses `Store.InMemory`; validate Firestore adapter under load |
| **Legal / policy pages** | Planned | `/legal/*` terms, privacy — see [legal.md](legal.md) |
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
| **Legal pages outline** | Done | [legal.md](legal.md) — routes not implemented |

---

## How to claim roadmap work

1. Open an issue or comment on an existing one describing which **Next** item you want (or propose a small slice of a **Planned** item).
2. Read the linked feature doc and [Contributing](contributing.md) conventions.
3. For marketplace UI, align with [design principles](marketplace.md#design-principles) — collections-first, guest-friendly, credits safety.
4. Ship with tests + doc updates; move the item toward **Done** in your PR description.

**Good starter issues:**

- Add one missing character portrait + verify pull in forge
- Add `Phoenix.LiveViewTest` for marketplace index mount (guest)
- PubSub broadcast in `Marketplace.place_bid/3` + subscribe in `MarketplaceLive` listing action
- Client-side countdown hook on listing detail timer bar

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
