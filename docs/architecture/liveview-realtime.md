# LiveView realtime architecture

How Galx keeps browser UI fresh: **PubSub** for gacha feeds and marketplace bids, **polling** as fallback, and a **client countdown** hook for listing timers.

**Decision record:** [ADR 001 — polling vs PubSub](../decisions/001-marketplace-polling-vs-pubsub.md)

---

## Overview

| Surface | Mechanism | Topics / timers |
|---------|-----------|-----------------|
| Landing pull feed | PubSub | `gacha:activity` → `pull_collected` |
| Forge + landing banner | PubSub | `gacha:rotation` → `rotation_tick`, `rotation_changed` |
| Marketplace home banner | PubSub (via `GachaLiveSync`) | Same rotation topics |
| Marketplace listings | Polling + PubSub + **client countdown** | Hook updates labels every second on listing detail |
| Batch reveal | PubSub | `batch:<id>` job progress |
| Marketplace bids (future) | PubSub (planned) | `marketplace:auction:<id>` |

---

## Gacha PubSub (shipped)

```mermaid
sequenceDiagram
  participant Domain as Gacha / Rotation
  participant BC as Gacha.Broadcasts
  participant EV as Events
  participant PS as PubSub
  participant LV as LiveView (Forge / Landing / Marketplace home)
  participant GLS as GachaLiveSync

  Domain->>BC: pull_collected(entry)
  BC->>EV: broadcast("gacha:activity", "pull_collected", payload)
  EV->>PS: publish
  PS->>LV: %Broadcast{}
  LV->>GLS: handle_pull_collected/2
  GLS->>LV: update recent_pulls, stats, highlight

  Domain->>BC: rotation_tick(banner)
  BC->>EV: broadcast("gacha:rotation", "rotation_tick", payload)
  PS->>LV: %Broadcast{}
  LV->>GLS: handle_rotation_tick/2
  GLS->>LV: update banner countdown
```

### Key modules

| Module | Role |
|--------|------|
| `AvatarBackend.Events` | Thin PubSub wrapper; topic helpers |
| `AvatarBackend.Gacha.Broadcasts` | Topic names + payload builders for gacha |
| `AvatarBackendWeb.GachaLiveSync` | Subscribe on mount; handle events; update assigns |

### Subscription (connected clients only)

```elixir
# GachaLiveSync.subscribe/1
if connected?(socket) do
  Events.subscribe(Broadcasts.activity_topic())   # "gacha:activity"
  Events.subscribe(Broadcasts.rotation_topic())   # "gacha:rotation"
end
```

`MarketplaceLive` calls `GachaLiveSync.subscribe/1` on mount for the **forge banner strip** only — not for auction state.

---

## Marketplace polling (shipped)

Listing and activity pages use `Process.send_after/3` in `MarketplaceLive` — no PubSub for bids yet.

```mermaid
sequenceDiagram
  participant Browser
  participant LV as MarketplaceLive
  participant M as Marketplace domain
  participant P as Presenter

  Browser->>LV: mount / navigate
  LV->>M: overview / get_auction / discover …
  M->>P: enrich maps
  M-->>LV: assigns
  LV->>LV: Process.send_after(:refresh_*)
  Note over LV: 90s index · 45s collection · 30s listing …
  LV->>M: reload on :refresh_*
  M-->>LV: updated assigns
  LV->>Browser: re-render (outbid flash if changed)
```

### Refresh intervals

Defined as module attributes in `MarketplaceLive`:

| Message | Interval | Pages |
|---------|----------|-------|
| `:refresh_index` | 90s | `/marketplace` |
| `:refresh_recent_sales` | 60s | `/marketplace/recent-sales` |
| `:refresh_ending_soon` | 45s | `/marketplace/ending-soon` |
| `:refresh_collection` | 45s | Character hub (for sale / sold) |
| `:refresh_activity` | 60s | `/marketplace/my` |
| `:refresh_listing` | 30s (15s if `endingSoon`) | Listing detail |

Polling handlers preserve query params (sort, filter, tab) when reloading.

---

## Marketplace PubSub (shipped)

Bid and settlement events broadcast from the domain layer; LiveView subscribes on listing detail and my activity. Polling timers remain as fallback.

```mermaid
sequenceDiagram
  participant API as Marketplace.place_bid
  participant BC as Marketplace.Broadcasts
  participant EV as Events
  participant PS as PubSub
  participant LV as MarketplaceLive (listing)
  participant Browser

  Browser->>LV: phx-click "place_bid"
  LV->>API: place_bid(uid, character_id, auction_id, amount)
  API->>BC: bid_placed(auction_map)
  BC->>EV: broadcast("marketplace:auction:<id>", "bid_placed", …)
  EV->>PS: publish
  PS->>LV: %Broadcast{}
  LV->>API: optional reload for full map
  LV->>Browser: updated price, badges, flash if outbid
```

### Proposed events

| Event | Trigger | Payload (minimal) |
|-------|---------|-------------------|
| `bid_placed` | Successful bid | `%{"auction" => map}` |
| `outbid` | Previous high bidder displaced | `%{"auctionId" => id, "refundAmount" => n}` |
| `settled` | Auction ended | `%{"auction" => map, "status" => "sold" \| "expired"}` |

### Proposed module layout

```text
lib/avatar_backend/marketplace/broadcasts.ex   # topic + broadcast helpers
lib/avatar_backend_web/live/marketplace_live_sync.ex   # optional, mirror GachaLiveSync
```

Subscribe in `apply_action(:listing, …)` when `connected?(socket)`:

```elixir
Events.subscribe(Marketplace.Broadcasts.auction_topic(auction_id))
```

Unsubscribe on leave or when navigating away.

### Migration strategy

1. Add broadcasts in domain layer after successful bid/settle — no LiveView change yet; verify with `Events.subscribe` in IEx.
2. Subscribe listing + my-activity LiveViews; handle `%Phoenix.Socket.Broadcast{}`.
3. Add LiveView tests for subscribe + event handling.
4. Reduce or remove listing poll interval once PubSub path is reliable (keep slow poll as fallback optional).

---

## Client countdown (shipped)

`priv/static/assets/marketplace.js` — `MarketplaceCountdown` hook on `window.AvatarHooks`.

The `marketplace_countdown/1` component sets `data-ends-at` / `data-starts-at` on listing detail, mobile bid bar, and ending-soon badges. The hook updates labels every second and animates the timer bar inside `data-marketplace-countdown-scope`. Server `Presenter` labels remain the SSR fallback.

---

## Batch reveal PubSub

Batch jobs use per-batch topics via `Events.batch_topic/1` (`"batch:" <> id`). `Collector` and reveal LiveView subscribe for job lifecycle — separate from gacha and marketplace.

→ [Batches API](../batches.md)

---

## Related

- [Marketplace](../marketplace.md) — UX, routes, known limitations
- [Gacha system](../gacha-system.md) — rotation and watchlist
- [Roadmap — M1](../roadmap.md#milestones)
- [Contributing — Example D](../contributing.md#example-d--pubsub-bid-broadcast-spike)
