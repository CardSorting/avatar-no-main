# Contributing to Galx

Thanks for your interest in contributing. The full guide lives in the documentation folder:

**→ [docs/contributing.md](docs/contributing.md)**

Quick links:

| Topic | Guide |
|-------|--------|
| Local setup | [docs/development.md](docs/development.md) |
| Planned work & priorities | [docs/roadmap.md](docs/roadmap.md) |
| LiveView realtime design | [docs/architecture/liveview-realtime.md](docs/architecture/liveview-realtime.md) |
| CI checks | [docs/ci.md](docs/ci.md) |
| Marketplace UX reference | [docs/marketplace.md](docs/marketplace.md) |
| Gacha catalog (no Elixir required) | [docs/gacha-content.md](docs/gacha-content.md) |
| Documentation hub | [docs/README.md](docs/README.md) |

Before opening a pull request:

```sh
cd backend && mix compile --warnings-as-errors && mix test
```

Pull requests should include a clear summary, test plan, and doc updates when behavior changes. See the [PR checklist](docs/contributing.md#pull-request-checklist) for details.
