# Architecture

High-level design notes for Galx. Feature guides cover day-to-day usage; these docs explain **how pieces connect** and **why** certain patterns were chosen.

| Doc | Topic |
|-----|--------|
| [Domain model](domain-model.md) | Instances, credits, auctions, ownership transfer |
| [LiveView realtime](liveview-realtime.md) | Gacha + marketplace PubSub, polling fallback, inventory events |
| [ADR index](../decisions/README.md) | Architecture decision records |
| [CI](../ci.md) | GitHub Actions workflow |

## System layers

```text
┌─────────────────────────────────────────────────────────────┐
│  LiveView (MarketplaceLive, ForgeLive, LandingLive, …)     │
│  Components + GachaLiveSync + MarketplaceLiveSync         │
├─────────────────────────────────────────────────────────────┤
│  Controllers (JSON API) + Plugs (Firebase session/bearer)   │
├─────────────────────────────────────────────────────────────┤
│  Domain contexts                                            │
│  Gacha · Marketplace · Batches · Credits (Ledger)           │
├─────────────────────────────────────────────────────────────┤
│  Stores                                                     │
│  File (registry, watchlist, dev ledger)                     │
│  InMemory (dev batches, marketplace) · Firestore (prod)     │
├─────────────────────────────────────────────────────────────┤
│  AvatarBackend.Events → Phoenix PubSub                      │
└─────────────────────────────────────────────────────────────┘
```

## Related

- [Documentation hub](../README.md)
- [Roadmap](../roadmap.md)
- [Contributing](../contributing.md)
