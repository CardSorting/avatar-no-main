# ADR 001: Marketplace live updates — polling first, PubSub next

**Status:** Accepted (interim — PubSub shipped 2026-06-10; polling retained as fallback)  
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

~~**Next roadmap item:** add `Marketplace.Broadcasts`~~ — **Done.** `Marketplace.Broadcasts` + `MarketplaceLiveSync` subscribe on listing, my activity, sell, marketplace home, and forge (user topic). Events include `bid_placed`, `outbid`, `settled`, `collectible_acquired`, `collectible_sold`, `listing_cancelled`. Polling intervals unchanged as fallback.

See [LiveView realtime architecture](../architecture/liveview-realtime.md).
