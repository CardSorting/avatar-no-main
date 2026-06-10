# ADR 001: Marketplace live updates — polling first, PubSub next

**Status:** Accepted (interim)  
**Date:** 2026-06-10

## Context

Marketplace listing detail, my activity, and browse pages need reasonably fresh bid state. Phoenix PubSub is already used for gacha rotation and pull feeds (`Gacha.Broadcasts`). Real-time bid streams add complexity: outbid refunds, settlement, multi-tab consistency, and guest vs signed-in views.

## Decision

Ship marketplace LiveView UX with **server-side polling** (`Process.send_after/3` in `MarketplaceLive`) at page-specific intervals (90s home → 15s urgent listing detail). Do **not** block the UX pass on PubSub bid events.

Gacha PubSub remains limited to rotation banner sync on marketplace **home** via `GachaLiveSync`.

## Consequences

- Users see bid updates within one refresh interval, not instantly
- Timer labels come from server presenter on each poll — no client-side countdown yet
- Lower operational risk for initial marketplace release
- Known limitation documented in [Marketplace](../marketplace.md#known-limitations)

## Follow-up

**Next roadmap item:** add `Marketplace.Broadcasts` (mirror `Gacha.Broadcasts`) and subscribe from listing + my-activity LiveViews. Keep polling as fallback or remove once PubSub is stable.

Suggested topic: `marketplace:auction:<auction_id>` with events `bid_placed`, `outbid`, `settled`.

See [Roadmap — Marketplace Next](../roadmap.md#marketplace--next) and [LiveView realtime architecture](../architecture/liveview-realtime.md).
