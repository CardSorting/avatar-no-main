# Development guide

Local setup, scripts, testing, and common troubleshooting for Galx.

**Contributors:** read [Contributing](contributing.md) for workflow and conventions. **Roadmap:** [Roadmap](roadmap.md).

## Prerequisites

- Elixir **1.18+** / Erlang OTP **27+**
- Node.js (for `npm run dev` and collection scripts)
- Firebase project (sign-in and API auth)
- OpenRouter API key (real image generation)

## First-time setup

```sh
cp .env.example .env
# Edit .env: OPENROUTER_API_KEY, NEXT_PUBLIC_FIREBASE_*
npm run dev
```

Open `http://localhost:4000`.

`npm run dev` runs `scripts/dev.mjs`, which:

1. Loads `.env` from the repo root
2. Optionally frees the target port (`DEV_CLEAN_PORTS`, default on)
3. Starts `mix run --no-halt` in `backend/`

Equivalent without Node:

```sh
cd backend && mix run --no-halt
```

## Project layout

```text
avatar-no-main/
  .env.example          # env template
  package.json          # npm scripts
  scripts/              # dev, clean, collection triggers
  backend/
    config/             # Elixir config (dev/test/prod)
    lib/avatar_backend/ # domain logic
    lib/avatar_backend_web/  # LiveView + controllers
    priv/gacha/         # gacha catalog (content)
    tmp/gacha/          # runtime registry + watchlist (gitignored)
    tmp/ledger/         # dev credits files (gitignored)
    test/
  docs/                 # this documentation
```

## npm scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Load `.env`, start Phoenix on `PORT` (default 4000) |
| `npm run dev:backend` | `mix run --no-halt` only |
| `npm run build` | `mix compile` |
| `npm run start` | Production-style `mix run --no-halt` |
| `npm run clean` | Remove build artifacts and temp dirs |
| `npm run trigger:collection` | Fire programmatic collection batch |
| `npm run test:collection` | End-to-end collection test (needs API key) |
| `npm run test:collection:mock` | Collection test with placeholder images |

## Environment variables

See `.env.example` for the authoritative list. Highlights:

| Variable | Required locally | Notes |
|----------|------------------|-------|
| `OPENROUTER_API_KEY` | For real images | Mock collection test skips this |
| `NEXT_PUBLIC_FIREBASE_*` | For sign-in | All six client fields |
| `PORT` | No | Default 4000 |
| `GACHA_DATA_DIR` | No | Default `backend/tmp/gacha` |
| `GACHA_ROTATION_DURATION_SECONDS` | No | 86400 prod; 60 in test |
| `LEDGER_DATA_DIR` | No | Default `backend/tmp/ledger` |
| `VERIFY_FIREBASE_SIGNATURE` | No | `false` only for claim-only local checks |

Production additionally requires `SECRET_KEY_BASE`, Firestore credentials, and hardened Firebase verification.

## Running tests

```sh
cd backend && mix test
```

Targeted suites:

```sh
cd backend && mix test test/gacha_test.exs test/gacha_rotation_test.exs
cd backend && mix test test/gacha_watchlist_test.exs test/gacha_activity_test.exs
cd backend && mix test test/gacha_controller_test.exs
cd backend && mix test test/marketplace_test.exs   # domain: auctions, bids, escrow, ownership
cd backend && mix test test/marketplace_live_test.exs test/forge_live_test.exs
cd backend && mix test test/firebase_auth_test.exs
```

The full suite is **242+ tests**. The same command runs in [CI](ci.md) on every pull request. Gacha tests reset `Stock`, `Registry`, and `Watchlist` in setup to avoid cross-test leakage.

## Resetting local state

| Data | Location | Reset |
|------|----------|-------|
| Owned instances | `GACHA_DATA_DIR/registry.json` | Delete file or directory |
| Watchlists | `GACHA_DATA_DIR/watchlist.json` | Delete file |
| Case stock | In-memory GenServer | Restart server, or `Stock.reset/0` in IEx |
| Credits | `LEDGER_DATA_DIR/` | Delete ledger files |
| Marketplace auctions | In-memory (dev) | Restart server |

Quick nuclear reset for gacha:

```sh
rm -rf backend/tmp/gacha/*
```

Then restart the server — stock re-seeds from catalog on first access.

## Interactive debugging

```sh
cd backend && iex -S mix
```

Useful calls:

```elixir
AvatarBackend.Gacha.stats()
AvatarBackend.Gacha.rotation_banner()
AvatarBackend.Gacha.roll()          # dry-run, no claim
AvatarBackend.Gacha.create_pull("your-firebase-uid")
AvatarBackend.Marketplace.overview()
AvatarBackend.Marketplace.list_collection("your-firebase-uid")
```

Inspect prompts:

```elixir
alias AvatarBackend.{CollectionRecipes, Gacha.Catalog}
{:ok, index} = Catalog.load_index()
char = Enum.find(index.characters, &(&1.id == "cipher_nine"))
[v | _] = char.variations
IO.puts CollectionRecipes.recipe_to_prompt(v.name, v.recipe, char.name)
```

## Health check

```sh
curl http://localhost:4000/health
```

Returns `status`, `auth: firebase`, ledger store type, and integrity flags — useful to confirm the app booted cleanly.

## Common issues

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Redirect to `/login` on `/forge` | No session | Sign in at `/login`; check Firebase env vars |
| API returns 401 | Missing or expired bearer token | Refresh Firebase ID token |
| Pull fails “reference image missing” | Portrait PNG absent | Add `priv/gacha/media/<id>.png` (see [gacha content](gacha-content.md)) |
| `Gacha catalog unavailable` (503) | Invalid or missing `index.json` | Fix JSON; check server logs |
| Featured banner empty but cases exist | `:rotation_exhausted` | Wait for next rotation or pull from future featured set |
| No generated images | Missing `OPENROUTER_API_KEY` | Set key in `.env` |
| Marketplace empty after restart | In-memory store cleared | Expected in dev — create test listings via `/marketplace/sell` or API |
| Port already in use | Previous dev server | `DEV_CLEAN_PORTS=1 npm run dev` or change `PORT` |

## Production build

```sh
MIX_ENV=prod mix compile
MIX_ENV=prod mix run --no-halt
```

Required env: `SECRET_KEY_BASE`, `OPENROUTER_API_KEY`, Firebase config, `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_JSON`.

Prod stores: Firestore for batches, ledger, and marketplace.

## Marketplace (LiveView)

The browser marketplace is implemented in `AvatarBackendWeb.MarketplaceLive` with **PubSub** for bids, outbid, win/sell, and inventory events (`MarketplaceLiveSync`), plus **polling** as fallback (listing detail refreshes every 30s, or 15s when closing soon). **My avatars** lives at `/forge/collection` (`ForgeLive`); it shares inventory state with the marketplace via `Gacha.collection/1` and `Marketplace.list_collection/1`.

For full navigation, query parameters, page-by-page UX, and API parity, see [Marketplace](marketplace.md).

### Manual QA checklist

After marketplace or inventory UX changes, spot-check in the browser:

| Route | What to verify |
|-------|----------------|
| `/marketplace` | Stat cards, guest banner, signed-in getting started, inventory bar, tab badges |
| `/marketplace/ending-soon` | Sort, high-bidder badges, guest CTA |
| `/marketplace/recent-sales` | Sold feed, sort |
| `/marketplace/characters/:id` | Hero, tabs (for sale / sold / about), price history |
| `/marketplace/characters/:id/listings/:id` | Bid form, trust strip, win/sold CTAs, outbid flash |
| `/marketplace/my` | Journey map, Purchases/Sales tabs, purchase card “Open in My avatars” |
| `/marketplace/sell` | Instance picker, `?item=` preselect, price chips, floor match |
| `/forge/collection` | Generating/owned/listed pills, shortcuts bar, live refresh after batch |

```sh
cd backend && mix test test/marketplace*
cd backend && mix test test/forge_live_test.exs
```

## Related

- [Contributing](contributing.md)
- [Roadmap](roadmap.md)
- [Authentication](authentication.md)
- [CI](ci.md)
- [Architecture](architecture/README.md)
- [Production](production.md)
- [Marketplace API](marketplace-api.md)
- [Gacha system](gacha-system.md)
- [Gacha content](gacha-content.md)
- [Batches API](batches.md)
- [Marketplace](marketplace.md)
