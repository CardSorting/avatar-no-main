# Roadmap

Planned features and priorities for Galx. The canonical, detailed roadmap is maintained in docs:

**→ [docs/roadmap.md](docs/roadmap.md)**

## Milestones

| Milestone | Theme | Status |
|-----------|-------|--------|
| **M0** | Marketplace UX foundation (browse, closing soon, my activity, sell, polling) | **Done** |
| **M1** | Marketplace realtime & quality (PubSub bids, LiveView tests, countdown hook) | In progress — PubSub + LiveView tests started |
| **M2** | Content completeness (6 missing character portraits) | **Next** |
| **M3** | Integrator & ops (marketplace OpenAPI, CI, Firestore staging) | In progress — CI + OpenAPI done |
| **M4** | Engagement (saved listings, watchlist alerts, price history) | Planned |

## At a glance

| Priority | Focus |
|----------|--------|
| **Next** | Client countdown hook, expand LiveView tests, 6 missing character portraits |
| **Planned** | Saved listings, price history, email/push watchlist, legal pages (`/legal/*`) |
| **Exploring** | Buy-now listings, credit purchase, collection offers |

## Portrait backlog (M2)

3 of 9 characters have reference PNGs. Missing: Relay Wisp, Signal Ghost, Ash Morrow, Ember Veil, Null Tide, Holo Anchor.

→ [Full table in docs/roadmap.md](docs/roadmap.md#portrait-backlog) · [Contributing portraits](docs/gacha-content.md)

## Contributing

- [docs/contributing.md](docs/contributing.md) — workflow, conventions, worked examples
- [docs/architecture/](docs/architecture/README.md) — domain model, LiveView realtime
- [docs/marketplace-api.md](docs/marketplace-api.md) — JSON API for integrators
- [docs/ci.md](docs/ci.md) — GitHub Actions checks
- [docs/production.md](docs/production.md) — deploy guide
