# Architecture decisions

Lightweight notes on non-obvious design choices. When a decision affects contributors or the roadmap, add a short ADR here and link it from [Roadmap](../roadmap.md#documentation--ongoing).

| ADR | Topic | Status |
|-----|-------|--------|
| [001](001-marketplace-polling-vs-pubsub.md) | Marketplace live updates: polling first, PubSub next | Accepted (interim) |
| [002](002-character-centric-hubs.md) | Listings grouped by character hub, not seller profile | Accepted |
| [003](003-credits-escrow-for-bids.md) | Bid amounts escrowed in ledger; outbid refunds | Accepted |

## Format

Each ADR is one markdown file:

```text
docs/decisions/NNN-short-title.md
```

Keep them short: **context**, **decision**, **consequences**, **follow-up** (if any).

## Related

- [Roadmap](../roadmap.md)
- [Contributing](../contributing.md)
- [Marketplace](../marketplace.md)
