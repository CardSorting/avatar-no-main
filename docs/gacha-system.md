# Gacha system

The gacha is a sealed-case collector integrated into the Phoenix LiveView UI. Users sign in, open packs from a **limited-time featured banner**, and receive uniquely minted avatar instances generated from `(base character, style variation)` pairs.

Featured banner pulls use **weighted rarity rates**, **soft/hard pity**, **spark welfare**, **category + spotlight rate-up**, and **scarcity print runs** (industry-style sealed inventory).

Collection characters ship **254 print variants** each (279,400 variants across 1,100 fantasy characters): signature SSR/UR tiers, category spotlight SSR, themed SR/R accents, universal SR finishes, and deep R alt-art abundance.

## Core concepts

| Term | Meaning |
|------|---------|
| **Base character** | Identity with a reference portrait (e.g. Cipher Nine). Manifest in `priv/gacha/characters/`. |
| **Variation** | Named style recipe / print run (e.g. Neon Arcade Runner). Defined in `index.json` or per-character. |
| **Booster case** | Sealed inventory per character. Default: 6 boxes × 36 packs × 10 cards = **2,160 pulls** per character. |
| **Card slot** | One pull opportunity for a `(character_id, variation_id)` inside a case. Stock is depleted per slot, not per character removal. |
| **Instance** | Unique owned avatar (`inst_*` id) minted when a pack opens. Multiple users can own the same look. |
| **Featured banner** | Up to 3 characters from one collection category per rotation cycle. |
| **Rarity pool** | UR / SSR / SR / R weighted selection with disclosed base rates. |
| **Pity** | Soft pity ramps SSR/UR weights; hard pity guarantees SSR+ at 90 pulls, UR at 200 (configurable). |
| **Spark** | Welfare track: every pull without SSR+ earns spark; at 10 pulls, next pull is guaranteed SSR+ (resets on SSR/UR). |
| **SR floor** | Industry 10-pull SR guarantee: every pull without SR+ earns floor progress; at 10 pulls, next is guaranteed SR+. |
| **SR drought** | After 20 pulls without SR+, SR/SSR weights increase until an SR+ is pulled (bad-luck relief). |
| **Novelty boost** | Unowned `(character, variation)` templates get a weight boost to favor collection completion. |
| **Character completion** | Featured characters you don't own yet get a weight boost to help roster completion. |
| **Category roster boost** | First-time collectors on a category banner get a boost across all slots in that category. |
| **Duplicate dampening** | Owned R-tier templates are slightly down-weighted to reduce duplicate fatigue. |
| **Signature chase** | Spotlight character archetype + herald prints get a boost until the base archetype is owned. |
| **Ascension chase** | Ascended/mythic prints get a boost when you own the archetype but not ascended yet. |
| **Effective rates** | Banner API exposes computed tier odds after rate-up modifiers on featured stock. |
| **Rate-up** | Archetype, ascended, mythic, spotlight, and category-accent prints on the active category banner get tiered boosts. |
| **Spotlight** | Lead featured character gets an additional rate-up; pity/spark SSR+ pulls anchor 50% to spotlight character. |
| **Watchlist** | Saved characters; alerts when they enter the featured banner. |

### Booster case math

Configured in `index.json` → `boosterCase`:

```text
total cards per character = boxesPerCase × packsPerBox × cardsPerPack
default                     = 6 × 36 × 10 = 2,160
```

Variations are **print runs** inside the case. Default split: `total_cards ÷ variation_count` copies each. Override per variation with `recipe.printRun.copiesPerCase`.

Collection sync distributes print runs by tier (UR ~2%, SSR ~4%, SR ~30%, R ~64% of 2,160). A character with 33 variations might have ~43 UR copies split across ascended + mythic, ~86 SSR across archetype + spotlight, and hundreds of R/SR finish copies.

Example with 8 variations and even split: 2,160 ÷ 8 = **270** copies per variation.

### Featured banner rotation

Only **3** characters are pullable at a time. The lineup rotates on a fixed timer (default 24 hours, `GACHA_ROTATION_DURATION_SECONDS`).

| State | Meaning |
|-------|---------|
| **Featured / live** | On the banner now; packs can draw from this character's remaining stock |
| **Up next** | Joins the banner when the countdown ends |
| **Later rotation** | Waiting for a future cycle in the schedule |
| **`:rotation_exhausted`** | Featured characters have no stock left, but other characters still have sealed case stock |

Pull selection filters `Stock.available_slots/0` to active banner character ids via `Rotation.filter_available_slots/1`.

## Directory layout

```text
backend/priv/gacha/
  index.json              # model, boosterCase, categories, shared variations
  media/                  # reference portrait PNGs/JPEGs
  characters/
    <category_id>/
      <character_id>.json

backend/tmp/gacha/        # runtime (override with GACHA_DATA_DIR)
  registry.json           # owned instances ledger
  watchlist.json          # per-user watchlists + last-seen cycle
```

## Pull lifecycle

```mermaid
sequenceDiagram
  participant UI as ForgeLive
  participant Gacha
  participant Rotation
  participant Stock
  participant Registry
  participant Batches
  participant Collector
  participant PubSub

  UI->>Gacha: create_pull(uid)
  Gacha->>Rotation: filter_available_slots
  Gacha->>Stock: pick random slot
  Gacha->>Registry: claim_instance → inst_*
  Gacha->>Batches: create_batch (1 job)
  Gacha->>Collector: watch(batch_id)
  UI->>UI: navigate /batches/:id

  Batches-->>Collector: batch_completed
  Collector->>Registry: finalize(batch_id, image_url)
  Collector->>PubSub: pull_collected (gacha:activity)
```

### Step by step

1. **Rotation gate** — `Gacha.pick_pair/1` loads available stock slots and keeps only characters on the featured banner.

2. **Stock consume** — `Stock.consume/2` decrements the print-run slot before minting.

3. **Instance mint** — `Registry.claim_instance/4` creates a unique `inst_*` entry with status `pending`.

4. **Generation** — One batch job with reference portrait (data URL) and recipe prompt from `CollectionRecipes.recipe_to_prompt/3`.

5. **Settlement** — `Collector` on terminal batch events:
   - `batch_completed` → `finalize/2`, broadcast `pull_collected`
   - `batch_failed` / `batch_cancelled` → `release/1`, stock restored

6. **Reveal** — `BatchLive` shows live PubSub progress on `batch:<id>`.

## Elixir modules

| Module | Role |
|--------|------|
| `AvatarBackend.Gacha` | Public API: `create_pull/1`, `stats/0`, `rotation_banner/0`, `forge_context/1`, watchlist helpers |
| `AvatarBackend.Gacha.Catalog` | Loads index + character manifests; portrait URLs |
| `AvatarBackend.Gacha.BoosterCase` | Case dimensions, print-run copy math |
| `AvatarBackend.Gacha.Stock` | Per `(character_id, variation_id)` stock; lazy seed from catalog |
| `AvatarBackend.Gacha.Pool` | Weighted slot selection, rate table, featured/spotlight rate-up |
| `AvatarBackend.Gacha.Pity` | Per-user soft/hard pity counters |
| `AvatarBackend.Gacha.Spark` | Per-user spark welfare track (guaranteed SSR+ cadence) |
| `AvatarBackend.Gacha.SrFloor` | Per-user SR+ floor track (10-pull SR guarantee) |
| `AvatarBackend.Gacha.Rotation` | Timed category banner cycles, schedule, pool summaries |
| `AvatarBackend.CollectionCatalog` | Collection category metadata mirrored from `collection-recipes.json` |
| `AvatarBackend.Gacha.RotationTicker` | PubSub countdown + rotation change broadcasts |
| `AvatarBackend.Gacha.Registry` | Instance ledger (GenServer + JSON) |
| `AvatarBackend.Gacha.Watchlist` | Per-user saved characters + notification state |
| `AvatarBackend.Gacha.Activity` | Recent pull feed + live stats |
| `AvatarBackend.Gacha.Broadcasts` | `gacha:activity` and `gacha:rotation` PubSub |
| `AvatarBackend.Gacha.Collector` | Batch watcher; finalize or release |
| `AvatarBackend.Gacha.Presenter` | camelCase JSON for API clients |
| `AvatarBackend.Gacha.Pulls` | Batch → pull metadata for LiveView |
| `AvatarBackend.CollectionRecipes` | Recipe JSON → generation prompt |

## Registry format

`registry.json` stores one entry per owned instance:

```json
{
  "entries": [
    {
      "collectibleId": "inst_a1b2c3d4e5f6a7b8",
      "characterId": "cipher_nine",
      "variationId": "neon_arcade_runner",
      "templateId": "cipher_nine::neon_arcade_runner",
      "ownerUid": "firebase-uid",
      "batchId": "batch_abc123",
      "status": "collected",
      "displayName": "Cipher Nine — Neon Arcade Runner",
      "characterName": "Cipher Nine",
      "variationName": "Neon Arcade Runner",
      "imageUrl": "https://...",
      "claimedAt": "2026-06-10T12:00:00Z",
      "collectedAt": "2026-06-10T12:00:30Z"
    }
  ]
}
```

Statuses: `pending` (generating), `collected` (finished).

Key registry functions:

| Function | Purpose |
|----------|---------|
| `claim_instance/4` | Mint `inst_*` on pull (pending) |
| `finalize/2` | Attach `imageUrl`, status → collected |
| `list_collected/1` | Finished instances for a user |
| `list_inventory/1` | Pending + collected (My avatars source) |
| `transfer_ownership/3` | Marketplace settlement → new buyer |

Reset dev data: delete files under `GACHA_DATA_DIR` or call `Registry.reset/0` and `Stock.reset/0` in tests.

## My avatars (`/forge/collection`)

The **inventory bag** for everything you own — mirrors game-item inventory UIs.

| UI state | Registry | Marketplace `listingStatus` |
|----------|----------|----------------------------|
| Image generating | `pending` | `generating` (+ `batchPath`) |
| Ready to sell | `collected` | `owned` |
| On auction | `collected` | `listed` (+ `listingPath`) |

- **Site header** link: My avatars (when signed in)
- **Shortcuts bar:** Sell · Purchases · Sales · My activity
- **Breadcrumbs:** `Home / Forge / My avatars`
- **Live refresh:** `pull_collected` on `gacha:activity` updates the page when your batch finishes; marketplace win/sell events also reload collection

`Gacha.collection/1` delegates to `Marketplace.list_collection/1` for signed-in users (presenter labels + listing state). Guests see only collected instances via `list_collected/1`.

Sell from a card: **Sell on marketplace** → `/marketplace/sell?item=<collectibleId>`.

→ [Marketplace — My avatars](marketplace.md#my-avatars---forgecollection)

## Featured banner UI

### Forge tabs (authenticated)

| Route | Tab |
|-------|-----|
| `/forge` | Featured banner — countdown, odds, open pack |
| `/forge/cases` | All cases — filters: all / featured / up next / later |
| `/forge/watchlist` | Saved collections + rotation status |
| `/forge/collection` | **My avatars** — full inventory bag (generating, owned, listed) |

### Landing (public)

- Banner teaser with carousel and countdown
- Live stats (featured cases, cards remaining, pulls in 24h)
- Community pull feed

### Watchlist notifications

- **☆ Watch** on any case card
- Notification banner on forge when a watched collection enters a new featured cycle
- Dismiss or visit `/forge/watchlist` to acknowledge (`lastSeenCycle` in `watchlist.json`)

## Realtime updates

| Topic | Events | Publisher |
|-------|--------|-----------|
| `gacha:rotation` | `rotation_tick`, `rotation_changed` | `RotationTicker` (1s) |
| `gacha:activity` | `pull_collected` | `Collector` on finalize (includes `owner_uid` on pull) |

`LandingLive`, `ForgeLive`, and `MarketplaceLive` subscribe via `GachaLiveSync` for rotation banner and community pull feed updates.

When `pull_collected` is for the **current user**, `GachaLiveSync` reloads My avatars collection + inventory summary and shows a ready flash. Marketplace home reloads inventory summary on the same event.

Marketplace bids and ownership use separate `marketplace:*` topics — see [LiveView realtime](architecture/liveview-realtime.md).

## Pull errors

`Gacha.create_pull/1` and the Forge **Open featured pack** button surface these domain errors:

| Atom | User-facing message (Forge) | Meaning |
|------|----------------------------|---------|
| `:rotation_exhausted` | Featured cases are empty — *N* cards remain in other collections. Browse All Cases or wait for the next banner. | All 3 featured characters have zero stock; off-banner collections may still have sealed case stock (`poolSummary.offRotationSlots`) |
| `:sold_out` | Every sealed case has been fully opened | No stock left anywhere in the catalog |
| `:missing_character_image` | A character reference image is missing | Portrait file absent under `priv/gacha/media/` |
| `:already_claimed` | That print run was just claimed by another pull | Race on the last slot of a variation |
| `:catalog_not_found` | Gacha catalog is missing | `index.json` not found |
| `:invalid_catalog` | Gacha catalog is invalid | JSON or schema validation failed |
| `:empty_catalog` | Gacha catalog has no characters | No character manifests discovered |
| `{:insufficient_variations, id, count}` | Dynamic | Character or index has fewer than 8 variations |

`:rotation_exhausted` is intentional — it distinguishes “wait for the next banner” from global `:sold_out`.

## HTTP API

### Public

```text
GET /api/gacha/rotation
GET /api/gacha/recent-pulls
GET /api/gacha/pity
GET /api/gacha/welfare
GET /gacha/characters/:character_id/portrait
```

`rotation` returns camelCase JSON via `Presenter.rotation_banner/1`:

- `characters`, `upcoming`, `waiting` — roster cards with `status`, `statusLabel`, `remaining`, `capacity`, `stockPercent`
- `schedule` — full rotation calendar with `startsInLabel` per cycle
- `pullSummary` — `canPull`, `oddsLabel`, `statusLabel`
- `poolSummary` — featured slot counts for equal-odds display
- `timeRemaining` — `{ days, hours, minutes, seconds, label, compactLabel }`

Example:

```sh
curl -s http://localhost:4000/api/gacha/rotation | jq '.pullSummary, .timeRemaining.compactLabel'
```

`recent-pulls` returns `{ pulls, stats }`:

- Each pull: `displayName`, `imageUrl`, `timeAgoLabel`, `featuredPull` (true when character is on current banner)
- Stats: `cardsRemaining`, `totalCards`, `featuredLive`, `pullsToday`

```sh
curl -s http://localhost:4000/api/gacha/recent-pulls | jq '.stats'
```

Portraits are served as static files with `Cache-Control: public, max-age=3600`. Missing portraits return **404** JSON.

### Authenticated

Requires `Authorization: Bearer <Firebase ID token>`. See [Authentication](authentication.md).

```text
GET  /api/gacha/watchlist
POST /api/gacha/watchlist/:character_id/toggle
POST /api/gacha/watchlist/acknowledge
```

Watchlist response shape:

```json
{
  "entries": [{ "id": "cipher_nine", "featuredNow": true, "rotationLabel": "Live now" }],
  "featuredCount": 1,
  "notifications": [{ "characterId": "cipher_nine", "characterName": "Cipher Nine" }]
}
```

## Configuration

| Variable / config | Default | Purpose |
|-------------------|---------|---------|
| `GACHA_DATA_DIR` | `backend/tmp/gacha` | Registry + watchlist persistence |
| `GACHA_ROTATION_DURATION_SECONDS` | `86400` | Banner cycle length (60s in test) |
| `gacha_rotation_per_cycle` | `3` | Featured characters per category cycle |
| `gacha_tier_weights` | UR 100 / SSR 400 / SR 1500 / R 8000 | Relative pull weights |
| `gacha_featured_rate_up` | `2.0` | Signature print boost on active category |
| `gacha_spotlight_rate_up` | `1.75` | Lead featured character boost |
| `gacha_spotlight_pity_anchor` | `0.5` | Pity/spark SSR+ pulls favor spotlight character |
| `gacha_novelty_boost` | `1.2` | Weight boost for unowned templates |
| `gacha_drought` | threshold 20 | SR drought relief multipliers |
| `gacha_spark` | threshold 10 / SSR guarantee | Spark welfare track |
| `gacha_sr_floor` | threshold 10 / SR guarantee | SR+ floor welfare track |
| `gacha_character_completion_boost` | `1.25` | Boost for unowned featured characters |
| `gacha_category_roster_boost` | `1.15` | Boost when user owns no characters in active category |
| `gacha_duplicate_dampening` | `0.85` | Weight multiplier for owned R-tier templates |
| `gacha_signature_chase_boost` | `1.4` | Spotlight character signature chase rate-up |
| `gacha_ascension_chase_boost` | `1.25` | Ascended/mythic chase when archetype owned |
| `gacha_pity` | SSR 90 / UR 200 | Hard pity thresholds (soft starts at 75 / 180) |
| `gacha_booster_case` | 6×36×10 | Test override: 1×1×254 in `config/test.exs` |
| `index.json` → `model` | `google/gemini-2.5-flash-image` | OpenRouter model |
| `OPENROUTER_API_KEY` | — | Required for generation |

## Testing

```sh
cd backend && mix test test/gacha_test.exs
cd backend && mix test test/gacha_rotation_test.exs
cd backend && mix test test/gacha_watchlist_test.exs
cd backend && mix test test/gacha_activity_test.exs
cd backend && mix test test/gacha_controller_test.exs
cd backend && mix test test/forge_live_test.exs
```

Tests reset `Stock`, `Registry`, and `Watchlist` in setup to avoid cross-test leakage.

## Collection print abundance

Synced from `scripts/variant-pools/` via `npm run sync:gacha`:

| Layer | Count | Gacha tier | Examples |
|-------|-------|------------|----------|
| Signature | 3 | SSR + UR | `archetype`, `ascended`, `mythic` |
| Category spotlight | 1 | SSR | `banner_sovereign`, `trench_herald`, … |
| Category SR accents | 6 | SR | `scale_sovereign`, `dynasty_scale`, … |
| Universal SR finishes | 28 | SR | `radiant_finish`, `inferno_lattice`, … |
| Category R accents | 3 | R | `scale_dust`, `ember_pelt`, … |
| Universal R alt-arts | 213 | R | `arcane_sigil`, `starlit_gleam`, … |

**Total: 254 variations × 1,100 collection characters = 279,400 print variants** (+ legacy cyberpunk characters).

### Catalog layout

Generated manifests are split for easier management at scale:

| Path | Purpose |
|------|---------|
| `backend/priv/gacha/characters/{category}/{id}.json` | Slim manifest (`baseRecipe` + blueprint ref only) |
| `backend/priv/gacha/categories/{category}.json` | Category roster (`characterIds`, counts) |
| `backend/priv/gacha/blueprints/collection-standard.json` | Shared accent catalog + layered slot templates per category |
| `scripts/variant-pools/` | Modular SR/R/category variant pool definitions |

Mixed prints use **tier-balanced layering** (depth and accent pools vary by rarity):

| Gacha tier | Layer depth | Accent pools |
|------------|-------------|--------------|
| **SSR** spotlight | 3–4 | SSR spotlight + category SR themes + universal SR finishes |
| **SR** | 4 | Category SR accents ↔ universal SR finishes (alternating) |
| **R** | 4–5 | Category R accents ↔ universal R finishes (denser common mix) |

Layers prefer **unique recipe sections** (background, vfx, accessories, etc.) before repeating. Full recipes expand at runtime — no per-character variation sidecars.

`Catalog.load_index/0` stubs slots from the category blueprint (fast). `Catalog.load_character/1` layers accents onto `baseRecipe` on demand. `Stock` seeds inventory from category indexes + blueprint without reading 1,100 sidecar files.

Rate-up tiers on the active category banner:

- **Mythic masterwork** — highest UR boost (×3.0 effective vs base)
- **Signature SSR/UR** — archetype, ascended (×2.0)
- **Spotlight SSR** — category herald print (×2.7)
- **Category accent SR** — themed finish (×2.4)
- **Other on-banner slots** — slight boost (×1.1)
- **Spotlight character** — additional ×1.75 on all their slots

## Related

- [Roadmap](roadmap.md) — watchlist notifications, mobile channel, portrait backlog
- [Contributing](contributing.md) — gacha and forge contribution patterns
- [Gacha content guide](gacha-content.md) — adding characters, variations, print runs
- [Authentication](authentication.md) — forge and watchlist require sign-in
- [Batches API](batches.md) — generation jobs created per pull
- [Development](development.md) — reset registry/stock, run tests
- [Marketplace](marketplace.md) — sell collected instances at auction; OpenSea/eBay-style LiveView UX
