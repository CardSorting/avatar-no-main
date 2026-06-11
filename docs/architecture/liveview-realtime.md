# LiveView realtime architecture

How Galx keeps browser UI fresh: **PubSub** for gacha feeds, marketplace bids, and inventory/ownership events; **polling** as fallback; and a **client countdown** hook for listing timers.

**Decision record:** [ADR 001 — polling vs PubSub](../decisions/001-marketplace-polling-vs-pubsub.md)

---

## Overview

| Surface | Mechanism | Topics / timers |
|---------|-----------|-----------------|
| Landing pull feed | PubSub | `gacha:activity` → `pull_collected` |
| Forge + landing banner | PubSub | `gacha:rotation` → `rotation_tick`, `rotation_changed` |
| **My avatars** (Forge collection) | PubSub | `pull_collected` (owner refresh), `marketplace:user:*` (win/sell) |
| Marketplace home | PubSub + polling | Rotation banner; inventory bar on `user:*` + `pull_collected` |
| Marketplace listings | PubSub + polling + **client countdown** | `marketplace:auction:*`; 30s/15s poll fallback |
| My activity / Sell | PubSub + polling | `marketplace:user:*`; 60s poll fallback |
| Batch reveal | PubSub | `batch:<id>` job progress |

---

## Gacha PubSub (shipped)

```mermaid
sequenceDiagram
  participant Domain as Gacha / Rotation
  participant BC as Gacha.Broadcasts
  participant EV as Events
  participant PS as PubSub
  participant LV as LiveView
  participant GLS as GachaLiveSync

  Domain->>BC: pull_collected(entry)
  BC->>EV: broadcast("gacha:activity", "pull_collected", %{pull, stats})
  EV->>PS: publish
  PS->>LV: %Broadcast{}
  LV->>GLS: handle_pull_collected/2
  GLS->>LV: recent_pulls, stats, owner collection refresh + flash
```

### Key modules

| Module | Role |
|--------|------|
| `AvatarBackend.Events` | Thin PubSub wrapper; topic helpers |
| `AvatarBackend.Gacha.Broadcasts` | `gacha:activity`, `gacha:rotation` |
| `AvatarBackendWeb.GachaLiveSync` | Subscribe on mount; handle gacha events |

### `pull_collected` payload

```elixir
%{
  pull: %{
    id: "inst_…",
    owner_uid: "firebase-uid",
    display_name: "…",
    …
  },
  stats: %{cards_remaining: …, …}
}
```

When `pull.owner_uid` matches the signed-in user, **Forge collection** and **marketplace inventory bar** reload without a full page refresh.

### Subscription (connected clients only)

```elixir
# GachaLiveSync.subscribe/1
if connected?(socket) do
  Events.subscribe(Broadcasts.activity_topic())   # "gacha:activity"
  Events.subscribe(Broadcasts.rotation_topic())   # "gacha:rotation"
end
```

`LandingLive`, `ForgeLive`, and `MarketplaceLive` call `GachaLiveSync.subscribe/1` on mount.

---

## Marketplace PubSub (shipped)

Bid, settlement, and ownership events broadcast from the domain layer. `MarketplaceLiveSync` subscribes on listing detail, my activity, sell, marketplace home, and forge (user topic).

```mermaid
sequenceDiagram
  participant API as Marketplace.place_bid
  participant BC as Marketplace.Broadcasts
  participant EV as Events
  participant PS as PubSub
  participant LV as MarketplaceLive
  participant MLS as MarketplaceLiveSync

  API->>BC: bid_placed(auction, previous_bidder_uid: …)
  BC->>EV: broadcast("marketplace:auction:<id>", "bid_placed", …)
  BC->>EV: broadcast("marketplace:user:<prev>", "outbid", …)
  PS->>LV: %Broadcast{}
  LV->>MLS: handle_auction_event / handle_user_event
  MLS->>LV: reload listing, flash, winning_count badge
```

### Topics and events

| Topic | Event | Trigger | Typical subscriber |
|-------|-------|---------|-------------------|
| `marketplace:auction:<id>` | `bid_placed` | Successful bid | Listing detail |
| `marketplace:auction:<id>` | `settled` | Auction ended | Listing detail |
| `marketplace:auction:<id>` | `cancelled` | Seller cancel | Listing detail |
| `marketplace:user:<uid>` | `outbid` | Displaced as high bidder | My activity, any page with user subscribe |
| `marketplace:user:<uid>` | `listing_first_bid` | First bid on seller's listing | My activity |
| `marketplace:user:<uid>` | `collectible_acquired` | Won auction | Forge, My activity, Marketplace home |
| `marketplace:user:<uid>` | `collectible_sold` | Sold auction | Forge, My activity, Marketplace home |
| `marketplace:user:<uid>` | `listing_cancelled` | Cancelled before bids | My activity |

### Key modules

| Module | Role |
|--------|------|
| `AvatarBackend.Marketplace.Broadcasts` | Topic names + broadcast helpers |
| `AvatarBackendWeb.MarketplaceLiveSync` | Subscribe + reload listing/activity/inventory |

### Subscription points

| LiveView | Topics |
|----------|--------|
| `MarketplaceLive` `:listing` | `marketplace:auction:<id>`, `marketplace:user:<uid>` |
| `MarketplaceLive` `:my`, `:sell`, `:index` | `marketplace:user:<uid>` |
| `ForgeLive` (signed in) | `marketplace:user:<uid>` |

---

## Marketplace polling (fallback)

Listing and activity pages also use `Process.send_after/3` in `MarketplaceLive` when PubSub is missed or the client was disconnected.

| Message | Interval | Pages |
|---------|----------|-------|
| `:refresh_index` | 90s | `/marketplace` |
| `:refresh_recent_sales` | 60s | `/marketplace/recent-sales` |
| `:refresh_ending_soon` | 45s | `/marketplace/ending-soon` |
| `:refresh_collection` | 45s | Character hub |
| `:refresh_activity` | 60s | `/marketplace/my` |
| `:refresh_listing` | 30s (15s if `endingSoon`) | Listing detail |

Polling handlers preserve query params (sort, filter, tab) when reloading.

---

## Client countdown (shipped)

`priv/static/assets/marketplace.js` — `MarketplaceCountdown` hook on `window.AvatarHooks`.

The `marketplace_countdown/1` component sets `data-ends-at` / `data-starts-at` on listing detail, mobile bid bar, and ending-soon badges. The hook updates labels every second and animates the timer bar inside `data-marketplace-countdown-scope`. Server `Presenter` labels remain the SSR fallback.

---

## Batch reveal PubSub

Batch jobs use per-batch topics via `Events.batch_topic/1` (`"batch:" <> id`). `Collector` and `BatchLive` subscribe for job lifecycle — separate from gacha rotation and marketplace bid topics.

→ [Batches API](../batches.md)

---

## Related

- [Marketplace](../marketplace.md) — UX, routes, user flows
- [Gacha system](../gacha-system.md) — rotation and watchlist
- [Domain model](domain-model.md) — ownership transfer
- [Roadmap](../roadmap.md)
- [Contributing](../contributing.md)
