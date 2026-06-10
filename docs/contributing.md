# Contributing

Thank you for helping improve Galx (Avatar Forge). This guide covers how to set up, where to work, code conventions, and what we expect in pull requests.

For local setup see [Development](development.md). For planned work see [Roadmap](roadmap.md).

## Ways to contribute

| Area | Good first tasks | Primary docs |
|------|------------------|--------------|
| **Gacha content** | Add character portraits, new variations, print-run tuning | [Gacha content](gacha-content.md) |
| **Marketplace UX** | Empty states, accessibility, mobile polish, refresh copy | [Marketplace](marketplace.md) |
| **Domain logic** | Auction rules, ledger edge cases, settlement | [Marketplace](marketplace.md), `backend/lib/avatar_backend/marketplace/` |
| **Gacha / Forge** | Rotation UX, watchlist, activity feed | [Gacha system](gacha-system.md) |
| **HTTP API** | New read endpoints, OpenAPI parity, error shapes | [Batches API](batches.md), [docs hub API map](README.md) |
| **Tests** | Domain tests, controller tests, LiveView tests (new) | [Development](development.md) |
| **Documentation** | Keep guides aligned with code; expand roadmap items | This file, [Roadmap](roadmap.md) |

You do not need Elixir experience to contribute **catalog-only** changes under `backend/priv/gacha/` — JSON and PNG updates load at runtime after a server restart.

## Development workflow

### 1. Fork and branch

```sh
git checkout -b your-name/short-description
```

Use a short branch name that matches the change (e.g. `add-relay-wisp-portrait`, `marketplace-pubsub-bids`).

### 2. Run the app

```sh
cp .env.example .env
# Set OPENROUTER_API_KEY and NEXT_PUBLIC_FIREBASE_* for full flows
npm run dev
```

Open `http://localhost:4000`. Sign-in requires a Firebase project configured in `.env`.

### 3. Make focused changes

Keep pull requests **small and reviewable**:

- One feature or fix per PR when possible
- Avoid mixing unrelated refactors with behavior changes
- Update docs when behavior, routes, or env vars change

### 4. Verify before opening a PR

```sh
cd backend && mix compile --warnings-as-errors
cd backend && mix test
```

These match the [CI workflow](ci.md). GitHub Actions runs the same steps on every pull request.

For marketplace domain changes:

```sh
cd backend && mix test test/marketplace_test.exs
```

For gacha changes:

```sh
cd backend && mix test test/gacha_test.exs test/gacha_rotation_test.exs test/gacha_watchlist_test.exs
```

After **LiveView UI** changes, run the [marketplace manual QA checklist](development.md#manual-qa-checklist) in the browser.

### 5. Open a pull request

Include in the PR description:

- **What** changed (user-visible summary)
- **Why** (bug fix, roadmap item, content addition)
- **Test plan** — commands run and manual steps checked

Link related roadmap items from [Roadmap](roadmap.md) when applicable.

GitHub pull requests use the [PR template](../.github/PULL_REQUEST_TEMPLATE.md). Issue templates: [bug report](../.github/ISSUE_TEMPLATE/bug_report.md), [feature request](../.github/ISSUE_TEMPLATE/feature_request.md), [portrait contribution](../.github/ISSUE_TEMPLATE/portrait_contribution.md).

## Worked examples

### Example A — Add a character portrait (no Elixir)

**Roadmap:** [Portrait backlog](roadmap.md#portrait-backlog)

1. Create `backend/priv/gacha/media/relay_wisp.png` (reference portrait for pulls).
2. Confirm manifest exists: `backend/priv/gacha/characters/netrunners/relay_wisp.json`.
3. Restart dev server (`npm run dev`).
4. Sign in → `/forge` → verify Relay Wisp can be pulled (or check `/gacha/characters/relay_wisp/portrait` returns 200).
5. Open PR with before/after screenshot; update portrait row in [roadmap.md](roadmap.md) to **Done**.

### Example B — Marketplace domain test

**Roadmap:** [LiveView test suite](roadmap.md#marketplace--next) (start with domain tests if new rules)

Add a test in `backend/test/marketplace_test.exs`:

```elixir
test "seller can cancel listing with zero bids" do
  {seller, collectible_id, character} = seed_collected_avatar("seller-cancel")
  {:ok, auction} = Marketplace.create_auction(seller, %{"collectibleId" => collectible_id, "startPrice" => 50})

  assert {:ok, cancelled} = Marketplace.cancel_auction(seller, character.id, auction["id"])
  assert cancelled["status"] == "cancelled"
end
```

Run `mix test test/marketplace_test.exs`. Reset helpers are already in `setup/1`.

### Example C — LiveView test (new suite)

No LiveView tests exist yet — adding `backend/test/marketplace_live_test.exs` is a welcome **Next** item.

Skeleton:

```elixir
defmodule AvatarBackendWeb.MarketplaceLiveTest do
  use AvatarBackendWeb.ConnCase, async: false

  import Phoenix.LiveViewTest

  test "guest sees sign-in CTA on marketplace home", %{conn: conn} do
    {:ok, view, html} = live(conn, ~p"/marketplace")
    assert html =~ "Sign in"
    assert has_element?(view, "a", "Closing soon")
  end
end
```

Use `async: false` if tests touch marketplace in-memory store. See [Contributing — Testing](#testing).

### Example D — PubSub bid broadcast (spike)

**Roadmap:** [Real-time bid updates](roadmap.md#marketplace--next)  
**ADR:** [001 — polling vs PubSub](decisions/001-marketplace-polling-vs-pubsub.md)

Follow the gacha pattern:

1. Add `AvatarBackend.Marketplace.Broadcasts` with `auction_topic/1` → `"marketplace:auction:" <> id`.
2. After successful `place_bid/4`, call `Events.broadcast(topic, "bid_placed", %{auction: map})`.
3. In `MarketplaceLive` listing `apply_action`, subscribe when `connected?(socket)`.
4. Handle `%Phoenix.Socket.Broadcast{}` in `handle_info/2` — reload listing assign, flash on outbid.
5. Keep existing polling as fallback until PubSub path is tested.

Reference: `Gacha.Broadcasts`, `GachaLiveSync`, `AvatarBackend.Events`.

## Project structure

```text
backend/
  lib/avatar_backend/           # Domain (no HTTP)
    gacha/                      # Rotation, stock, registry, watchlist
    marketplace/                # Auctions, presenter, stores
    batches/                    # Job orchestration
    credits/                    # Ledger
  lib/avatar_backend_web/       # HTTP + LiveView
    live/                       # MarketplaceLive, ForgeLive, LandingLive, …
    components/                 # Function components (UI building blocks)
    controllers/                # JSON API
  priv/gacha/                   # Catalog content (JSON + media)
  priv/static/assets/           # CSS (app.css)
  test/                         # ExUnit suites
docs/                           # You are here
```

**Rule of thumb:** business rules live in `avatar_backend`; rendering and events live in `avatar_backend_web`. Prefer extending existing modules over new abstractions.

## Code conventions

### Elixir / Phoenix

- Target **Elixir 1.18+** / OTP 27+ (see `backend/mix.exs`)
- Run `mix format` on changed `.ex` / `.exs` files before submitting
- Prefer explicit `alias` at module top over long module names inline
- Domain functions return `{:ok, result}` / `{:error, reason}` tuples where the codebase already does

### LiveView

| Do | Don't |
|----|-------|
| Pass `{assigns}` to function components after `assign(assigns, …)` | Pass `{@assigns}` — spreads internal socket keys and can crash child components |
| Use `Phoenix.LiveView.connected?(socket)` | `import Phoenix.LiveView, only: [connected?: 1]` |
| Keep refresh intervals as module attributes in the LiveView | Scatter magic numbers across components |
| Use `handle_info` + `Process.send_after/3` for polling refresh | Block the process in refresh handlers |

**Marketplace pattern:** `MarketplaceLive` owns routes, `apply_action/3`, events, and refresh timers. UI markup lives in `MarketplaceComponents`. Human-readable labels live in `Marketplace.Presenter` — enrich once in `Auction.to_map/1`, do not double-enrich in list functions.

### Function components

- Declare attrs with `attr/3` at the top of each component
- Use `:if` / `:for` in HEEx templates; avoid complex logic in templates — push to presenter or private functions
- Match existing CSS class prefixes (`marketplace-*`, `gacha-*`)

### JSON API

- Public browse endpoints return **camelCase** keys (match existing marketplace and gacha controllers)
- Authenticated routes use `AvatarBackendWeb.Plugs.VerifyFirebaseToken`
- Browser session routes use the session plug stack documented in [Authentication](authentication.md)

### Gacha catalog

- Character ids are stable slugs — never rename without a migration plan
- Minimum **8 variations** per character (shared or inline)
- Portrait path must exist before pulls work: `priv/gacha/media/<character_id>.png`
- See [Gacha content](gacha-content.md) for validation rules

## Testing

### What exists today

| Layer | Examples | Notes |
|-------|----------|-------|
| Domain | `marketplace_test.exs`, `gacha_test.exs`, `ledger_test.exs` | Preferred for business rules |
| Controllers | `gacha_controller_test.exs`, `batch_controller_test.exs` | HTTP status + JSON shape |
| Auth | `firebase_auth_test.exs` | Token verification helpers |

**189 tests** in the full suite (`cd backend && mix test`).

### What we want more of

- **LiveView tests** for critical marketplace and forge flows (not yet present — good first contribution)
- Presenter label coverage when adding new auction states
- Edge cases around settlement, outbid refunds, and seller cancel

### Test setup patterns

Marketplace tests reset in-memory state in `setup`:

```elixir
Stock.reset()
Registry.reset()
InMemory.reset()
Marketplace.reset()
```

Gacha tests reset `Stock`, `Registry`, and `Watchlist`. Use `async: false` when tests share GenServer or file-backed state.

Use `AvatarBackend.Test.AuthHelpers` for bearer tokens in controller tests.

## Documentation

When your change affects users or integrators, update the relevant guide:

| Change type | Update |
|-------------|--------|
| New LiveView route or query param | [Marketplace](marketplace.md), [docs hub](README.md), root [README](../README.md) |
| New public API route | Same + [Batches API](batches.md) if batch-related |
| New env var | `.env.example` + [Development](development.md) |
| Planned but not shipped feature | [Roadmap](roadmap.md) only — do not document as current behavior |
| Shipped roadmap item | Move from roadmap **Planned** to **Done**; document in the feature guide |

Keep [Known limitations](marketplace.md#known-limitations) in sync with reality.

## Pull request checklist

- [ ] `mix compile --warnings-as-errors` passes
- [ ] `mix test` passes (or targeted suites for scoped changes)
- [ ] Manual browser check for LiveView / CSS changes
- [ ] Docs updated if routes, API, env, or UX behavior changed
- [ ] No secrets committed (`.env`, service account JSON, API keys)
- [ ] Catalog JSON validated (restart server; spot-check forge or `/health`)

## Commit messages

Write clear, complete sentences. Summarize **user-visible outcome** and scope:

```
Add recent-sales auto-refresh and quick-link chips on marketplace home

- 60s polling on /marketplace/recent-sales
- Guest quick start links to closing soon when count > 0
- Docs updated in marketplace.md
```

Avoid one-word commits (`fix`, `wip`) on shared branches.

## Getting help

- Read the [documentation hub](README.md) for architecture and API maps
- Check [Roadmap](roadmap.md) before starting large features — avoid duplicate work
- For marketplace UX intent, read design principles in [Marketplace](marketplace.md#design-principles)

## Related

- [Development guide](development.md) — setup, scripts, troubleshooting
- [Roadmap](roadmap.md) — planned features and priorities
- [Gacha content](gacha-content.md) — catalog contributions without Elixir
- [Marketplace API](marketplace-api.md) — JSON reference for integrators
- [Production](production.md) — deploy and Firestore
- [Architecture decisions](decisions/README.md) — ADRs for non-obvious choices
- [LiveView realtime](architecture/liveview-realtime.md) — PubSub vs polling
- [CI](ci.md) — automated checks on PRs
