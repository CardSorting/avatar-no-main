# Gacha system

The gacha is a lootbox-style collector built into the Phoenix LiveView UI at `http://localhost:4000`. Each pull randomly selects an **available collectible** — a `(base character, style variation)` pair — applies that variation's recipe to the character's reference portrait, and queues exactly **one** image generation job.

There is **no rarity tiering**. Every remaining collectible in the pool has equal odds.

## Concepts

| Term | Meaning |
|------|---------|
| **Base character** | A unique identity with a reference portrait (e.g. Cipher Nine). Defined in `backend/priv/gacha/characters/`. |
| **Variation** | A named style recipe applied on top of a base (e.g. Neon Arcade Runner). Defined in `backend/priv/gacha/index.json` or per-character. |
| **Collectible** | One `(character_id, variation_id)` pair. This is what a pull claims. Display name: `Cipher Nine — Neon Arcade Runner`. |
| **Claim** | A reserved collectible while generation runs. Released on failure/cancel; finalized on success. |
| **Collection** | Collectibles that finished generation and are marked `collected` in the registry. |

### Pool math

If you have **N** base characters and each has **V** variations (minimum **8**), the total collectible pool is:

```text
total collectibles = N × V
```

Example today: 9 bases × 8 variations = **72** unique collectibles.

The same base can appear many times in the pool (once per variation), but each specific pair can only be owned once globally.

## Directory layout

```text
backend/priv/gacha/
  index.json                 # model, categories, shared variation library
  media/                     # reference portrait PNGs/JPEGs
  characters/
    <category_id>/
      <character_id>.json    # one manifest per base character

backend/tmp/gacha/
  registry.json              # persisted claims (created at runtime)
```

Override the registry location with `GACHA_DATA_DIR` (directory) or `gacha_registry_path` in config.

## Pull lifecycle

```mermaid
sequenceDiagram
  participant UI as HomeLive
  participant Gacha
  participant Catalog
  participant Registry
  participant Batches
  participant Collector

  UI->>Gacha: create_pull(uid)
  Gacha->>Catalog: load_index()
  Gacha->>Registry: available_collectible_ids()
  Gacha->>Gacha: pick random (character, variation)
  Gacha->>Registry: claim(collectible_id, uid, metadata)
  Gacha->>Catalog: load_character (reference image)
  Gacha->>Batches: create_batch (1 job, referenceImage)
  Gacha->>Registry: attach_batch(collectible_id, batch_id)
  Gacha->>Collector: watch(batch_id)
  UI->>UI: navigate to /batches/:id

  Note over Batches: JobQueue runs OpenRouter generation

  Batches-->>Collector: batch_completed / batch_failed / batch_cancelled
  alt success
    Collector->>Registry: finalize(batch_id, image_url)
  else failure or cancel
    Collector->>Registry: release(batch_id)
  end
```

### Step by step

1. **Pool scan** — `AvatarBackend.Gacha.Catalog` loads `index.json` and discovers all `characters/**/*.json` manifests. Each character is merged with its variation list (default: all index variations).

2. **Random selection** — `AvatarBackend.Gacha` picks uniformly from collectibles not present in the registry.

3. **Atomic claim** — `AvatarBackend.Gacha.Registry` reserves the collectible before the batch is created. If two pulls race on the same pair, the loser gets `:already_claimed` and must roll again.

4. **Generation** — A single batch job is created with:
   - `referenceImage` = the base character portrait (data URL loaded from `media/`)
   - `prompt` = built by `AvatarBackend.CollectionRecipes.recipe_to_prompt/3` using the variation's **display name** and structured recipe sections

5. **Realtime UI** — `BatchLive` subscribes to PubSub on `batch:<id>` for progress and the finished image.

6. **Settlement** — `AvatarBackend.Gacha.Collector` listens for terminal batch events:
   - `batch_completed` → `Registry.finalize/2` (collectible stays off the market)
   - `batch_failed` / `batch_cancelled` → `Registry.release/1` (collectible returns to the pool)

## Elixir modules

| Module | Role |
|--------|------|
| `AvatarBackend.Gacha` | Public API: `create_pull/1`, `roll/0`, `stats/0`, `collection/0` |
| `AvatarBackend.Gacha.Catalog` | Loads index + character manifests; validates minimum variation count |
| `AvatarBackend.Gacha.Registry` | Global ownership ledger (GenServer + JSON persistence) |
| `AvatarBackend.Gacha.Collector` | Watches batch PubSub topics; finalize or release claims |
| `AvatarBackend.Gacha.Pulls` | In-memory batch → pull metadata for LiveView display names |
| `AvatarBackend.CollectionRecipes` | Turns structured recipe JSON into generation prompts |

## Registry format

`backend/tmp/gacha/registry.json` stores one entry per claimed collectible:

```json
{
  "entries": [
    {
      "collectibleId": "cipher_nine::neon_arcade_runner",
      "characterId": "cipher_nine",
      "variationId": "neon_arcade_runner",
      "ownerUid": "local",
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

Statuses:

- `pending` — claimed, generation in flight
- `collected` — generation succeeded; permanently removed from the pool

Delete `registry.json` (or call `Registry.reset/0` in tests) to reset the market.

## Featured banner rotation

Pulls are limited to a **limited-time featured banner**, similar to gacha games
(Genshin/Honkai-style event banners). Only **3 character collections** are
eligible per cycle; the lineup rotates on a fixed timer.

| Term | Meaning |
|------|---------|
| **Featured banner** | The 3 collections you can open packs from right now |
| **Up next** | The next trio that becomes featured when the timer ends |
| **Rotation schedule** | Full loop of banner cycles across the roster |
| **`:rotation_exhausted`** | Featured cases are empty but other collections still have stock |

```text
GET /api/gacha/rotation             # camelCase JSON (countdown, featured, upcoming, schedule, odds)
GET /api/gacha/recent-pulls         # Community pull feed + live counters
GET /gacha/characters/:id/portrait  # Character reference portrait (when available)
```

The landing page (`/`) shows a public featured-banner teaser with a swipeable carousel; signed-in users pull at `/forge`.
The forge uses tab navigation: **Featured banner** · **All cases** (filterable) · **Watchlist** · **My pulls**.

Use **☆ Watch** on any case to save it; the watchlist tab shows rotation status and alerts when a saved collection enters the featured banner.
Authenticated API: `GET /api/gacha/watchlist`, `POST /api/gacha/watchlist/:character_id/toggle`, `POST /api/gacha/watchlist/acknowledge`.

The landing page and forge show a **live pull feed** of recent community opens. Watchlist notifications persist per banner cycle until dismissed or visiting the watchlist tab.

### Realtime updates

`Gacha.RotationTicker` publishes banner countdown ticks and rotation changes on `gacha:rotation`.
When a pull finishes generating, `Gacha.Collector` broadcasts `pull_collected` on `gacha:activity`.
Landing, Forge, and Marketplace LiveViews subscribe so feeds and timers update without a full page reload.

Configure cycle length with `GACHA_ROTATION_DURATION_SECONDS` (default `86400` = 24h).
Test env uses a 60-second cycle.

## LiveView routes

| Route | Page |
|-------|------|
| `/forge` | Featured banner — countdown, live trio, pack pull, upcoming preview |
| `/forge/cases` | All sealed cases — featured / up next / later rotation labels |
| `/forge/watchlist` | Saved collections — highlights when featured |
| `/forge/collection` | Your collected pulls |
| `/batches/:id` | Reveal page — live progress and finished image with display name |

## Configuration

| Variable / config | Default | Purpose |
|-------------------|---------|---------|
| `GACHA_DATA_DIR` | `backend/tmp/gacha` | Directory for `registry.json` |
| `GACHA_ROTATION_DURATION_SECONDS` | `86400` | Seconds per featured banner cycle |
| `gacha_rotation_per_cycle` | `3` | Collections featured per cycle (config) |
| `index.json` → `model` | `google/gemini-2.5-flash-image` | OpenRouter model for gacha pulls |
| `OPENROUTER_API_KEY` | — | Required for real generation |

## Testing

```sh
cd backend && mix test test/gacha_test.exs
```

Tests call `Registry.reset/0` in setup so claims do not leak between cases.

## Related docs

- [Extending characters and variations](gacha-content.md) — how to add bases, recipes, and categories
