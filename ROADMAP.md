# Roadmap

Planned features and priorities for Galx. The canonical, detailed roadmap is maintained in docs:

**→ [docs/roadmap.md](docs/roadmap.md)**

## Milestones

| Milestone | Theme | Status |
|-----------|-------|--------|
| **M0** | Marketplace UX foundation (browse, closing soon, my activity, sell, polling) | **Done** |
| **M1** | Marketplace realtime & quality (PubSub, countdown, LiveView tests) | **Done** |
| **M2** | Content completeness (9 portraits; rotation exhaustion copy) | **Done** |
| **M3** | Integrator & ops (marketplace OpenAPI, CI, Firestore staging) | In progress — CI + OpenAPI + collection API done |
| **M4** | Engagement (saved listings, watchlist alerts, price history) | In progress — saved listings + price history shipped |

## At a glance

| Priority | Focus |
|----------|--------|
| **Next** | Price history charts, saved-listing email/push alerts, Firestore staging soak |
| **Planned** | Price history, email/push watchlist, Firestore staging soak |
| **Exploring** | Buy-now listings, credit purchase, collection offers |

## Portrait backlog (M2)

All 9 characters have dedicated reference PNGs in `backend/priv/gacha/media/`.

→ [Full table in docs/roadmap.md](docs/roadmap.md#portrait-backlog) · [Contributing portraits](docs/gacha-content.md)

## Contributing

- [docs/contributing.md](docs/contributing.md) — workflow, conventions, worked examples
- [docs/architecture/](docs/architecture/README.md) — domain model, LiveView realtime
- [docs/marketplace-api.md](docs/marketplace-api.md) — JSON API for integrators
- [docs/ci.md](docs/ci.md) — GitHub Actions checks
- [docs/production.md](docs/production.md) — deploy guide
