# Changelog

Galx (Avatar Forge) — Elixir/Phoenix LiveView avatar generation, sealed-case gacha, and character-centric marketplace.

> **Note:** Entries before 2026-06-10 from the former Next.js frontend stack were removed. The app is now a single Phoenix backend with LiveView UI. See [docs/README.md](../docs/README.md) for current documentation.

---

## [Unreleased] — 2026-06-10

### Documentation

Full documentation pass aligned with the current codebase:

- **[README.md](../README.md)** — quick start, complete route/API tables, architecture summary
- **[docs/README.md](../docs/README.md)** — documentation hub with system diagram and reading order
- **[docs/development.md](../docs/development.md)** — local setup, npm scripts, testing, data reset, troubleshooting
- **[docs/authentication.md](../docs/authentication.md)** — Firebase browser session + bearer API flow
- **[docs/batches.md](../docs/batches.md)** — batch orchestration, programmatic collections, OpenAPI
- **[docs/gacha-system.md](../docs/gacha-system.md)** — pull errors, API examples, realtime PubSub
- **[docs/gacha-content.md](../docs/gacha-content.md)** — 9-character roster table, 8 shared variations
- **[docs/marketplace.md](../docs/marketplace.md)** — bid rules, HTTP error codes, create-listing examples
- **[.env.example](../.env.example)** — cross-links to relevant doc sections

**189 tests passing** (`cd backend && mix test`).

---

## 2026-06-10 — Realtime gacha feeds

**Commit:** `39e215b`

### Added

- **`Gacha.RotationTicker`** — global GenServer; 1s tick publishes `rotation_tick` and `rotation_changed` on `gacha:rotation`
- **`Gacha.Broadcasts`** — PubSub helpers for `gacha:rotation` and `gacha:activity`
- **`Gacha.Activity`** — `recent_pulls/1`, `live_stats/0` for landing and forge feeds
- **`Gacha.Watchlist`** — per-user saved characters, `lastSeenCycle` notifications, `watchlist.json` persistence
- **`Gacha.Presenter`** — camelCase JSON for rotation, watchlist, recent pulls, live stats
- **`GachaLiveSync`** — shared LiveView subscribe/handlers for Landing, Forge, Marketplace
- **`GachaComponents`** — hero banner, countdown, schedule, watchlist panel, notification banner, pull feed, marketplace strip
- **Forge tabs** — `/forge`, `/forge/cases`, `/forge/watchlist`, `/forge/collection` with case filters (all / featured / up next / later)
- **API routes** — `GET /api/gacha/recent-pulls`, watchlist CRUD under `/api/gacha/watchlist*`
- **Tests** — `gacha_activity_test.exs`, `gacha_watchlist_test.exs`, extended rotation/controller tests

### Changed

- **`Gacha.Collector`** — broadcasts `pull_collected` on successful finalize
- **`ForgeLive`** — uses shared rotation ticker (removed per-page timer); rotation rollover flash; watch toggle
- **`LandingLive`** — banner teaser carousel, live stats, community pull feed with pop animation on new pulls
- **`MarketplaceLive`** — featured forge banner strip with live countdown for signed-in users
- **`Rotation`** — upcoming preview, full schedule with `startsInLabel`, pool/odds summaries

### Live surfaces

| Surface | Live updates |
|---------|--------------|
| Landing | Banner countdown, live stats, pull feed |
| Forge | Countdown, community feed, stock counters, rotation flash |
| Marketplace | Featured banner strip countdown |

---

## 2026-06-10 — Featured banner rotation

**Commit:** `85388e3` (extended in `39e215b`)

### Added

- **`Gacha.Rotation`** — 3 character collections per cycle; deterministic roster; countdown metadata
- **`GET /api/gacha/rotation`** — featured banner JSON (cycle index, expiry, featured character ids)
- **`:rotation_exhausted`** — distinct from `:sold_out` when featured cases are empty but off-rotation stock remains
- **`gacha_rotation_per_cycle: 3`** and **`GACHA_ROTATION_DURATION_SECONDS`** (86400 prod, 60s test)

### Changed

- **`Gacha.pick_pair/1`** — filters `Stock.available_slots/0` to active banner character ids only
- **`ForgeLive`** — featured rotation banner with 3 cards, countdown, disabled pull when featured sold out

---

## 2026-06-10 — Sealed booster cases + marketplace

**Commit:** `e7fb215`

### Added

- **Booster case model** — default 6 boxes × 36 packs × 10 cards = **2,160 pulls** per character
- **`Gacha.BoosterCase`** — case math, `recipe.printRun.copiesPerCase`
- **`Gacha.Stock`** — per `(character_id, variation_id)` slot inventory; lazy seed from catalog
- **`AvatarBackend.Marketplace`** — character hub auctions, bids, settlement, browse/discover APIs
- **`MarketplaceLive`** — `/marketplace` routes (browse, character hubs, listing detail, sell, my activity)
- **`Marketplace.Settler`** — background auto-settlement of ended auctions
- **Instance ownership** — each pull mints unique `inst_*` id; multiple users can own the same look
- **`priv/gacha/index.json`** — `boosterCase` block + example `printRun` on Neon Arcade Runner

### Changed

- **Before:** one global owner per `(character, variation)` — pull removed slot forever
- **After:** pulls consume print-run stock; character stays in pool until case depleted
- Failed generation restores stock via `Collector.release/1`
- Forge copy: “Open pack” with per-character case progress bars

**Capacity:** 9 characters × 2,160 = 19,440 total openings before global sell-out.

---

## 2026-06-10 — Firebase auth, landing, ledger hardening

**Commit:** `7157f40`

### Added

- **Firebase Authentication** — browser sign-in via `firebase_auth.js`; `POST /auth/session`; `Plugs.FirebaseAuth` for API bearer tokens
- **`LoginLive`** — `/login` (guest-only session)
- **`LandingLive`** — public `/` marketing page with persona showcase
- **`Landing.Artworks`** — curated artwork grid data
- **`FetchSessionUser`** plug — session user on all browser requests
- **Ledger policy layer** — atomic balance checks, double-spend prevention, negative amount rejection
- **`Ledger.Policy`** — validates journal entries before persistence
- **Gacha docs** — initial `docs/gacha-system.md`, `docs/gacha-content.md`
- **Tests** — `firebase_auth_test.exs`, extended `ledger_test.exs`, `auth_helpers.ex`

### Changed

- **`HomeLive` → `ForgeLive`** — gacha forge at `/forge` (auth required)
- Removed **`AssignLocalUser`** plug (replaced by Firebase session)
- **`require_spend_request_id: true`** in production for credit spends
- Health endpoint reports `auth: firebase`, ledger store status

### Removed

- Local single-user auth shortcut from earlier same-day refactor

---

## 2026-06-10 — Gacha catalog expansion

**Commit:** `220a6cf`

### Added

- **Minimum 8 variations** per character (index + per-character manifests)
- Collectibles tracked per `(character_id, variation_id)` template; unique `inst_*` instances at pull time
- **9 base characters** across 3 categories (netrunners, ronin, voidseekers)

---

## 2026-06-10 — Phoenix LiveView UI

**Commit:** `b6ef62a`

### Added

- Phoenix LiveView pages wired to Elixir domain layer
- **`BatchLive`** — `/batches/:id` reveal with live PubSub progress
- Shared layouts, nav, and CSRF-protected browser pipeline

### Changed

- Primary UI moved from separate frontend into `backend/lib/avatar_backend_web/live/`

---

## 2026-06-10 — Local batch queue

**Commit:** `48a0dfa`

### Added

- **`Batches.JobQueue`** — `:queue`-backed in-process worker pool (replaces Cloud Tasks)
- **`Batches.Scheduler`**, **`OrchestratorSupervisor`**, **`Recovery`** — batch lifecycle in Elixir
- OpenRouter image generation called directly from Phoenix

### Changed

- Batch orchestration fully in-process; optional internal job callbacks at `/api/internal/jobs/:id/*`

---

## 2026-06-10 — Headless API refactor

**Commits:** `1607192`, `5e1c652`

### Changed

- Avatar Forge refactored to headless Elixir API (avatar + batch endpoints)
- Temporary removal of multi-user auth for local single-user dev (`5e1c652`) — **later restored** with Firebase in `7157f40`

---

## 2026-05-31 — Phoenix endpoint migration (legacy hybrid)

**Commit:** `815b6e1`

### Added

- Phoenix Endpoint (Bandit) replacing hand-rolled `:gen_tcp` HTTP server
- Phoenix PubSub, Firebase-verified channels, REST router with plugs
- Next.js frontend socket client for generation realtime (subsequently replaced by LiveView)

> This commit marks the start of the Elixir/Phoenix backend. The Next.js app layer was later retired in favor of LiveView (`b6ef62a`).

---

## Known gaps / future work

Tracked in [docs/roadmap.md](../docs/roadmap.md). Summary:

| Item | Status |
|------|--------|
| Email/push watchlist notifications | Not implemented (in-app banner only) — see [Roadmap](../docs/roadmap.md#gacha--forge--next) |
| Phoenix Channel `gacha:activity` for mobile | Optional — see [Roadmap](../docs/roadmap.md#gacha--forge--next) |
| Character portraits | 3 of 9 characters have PNGs in `priv/gacha/media/` — see [Roadmap](../docs/roadmap.md#portrait-backlog) |
| Legal pages (`/legal/*`) | Not present — see [Roadmap](../docs/roadmap.md#platform--production--planned) |
| Marketplace real-time bids | Polling only — see [Roadmap](../docs/roadmap.md#marketplace--next) |

---

## Related

- [Documentation hub](../docs/README.md)
- [Contributing guide](../docs/contributing.md)
- [Roadmap](../docs/roadmap.md)
- [Architecture decisions](../docs/decisions/README.md)
- [LiveView realtime](../docs/architecture/liveview-realtime.md)
- [Production](../docs/production.md)
- [Marketplace API](../docs/marketplace-api.md)
- [Development guide](../docs/development.md)
