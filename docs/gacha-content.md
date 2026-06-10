# Extending gacha content

How to add **base characters**, **style variations** (recipes), **print runs**, and **categories** to the gacha catalog. Content lives under `backend/priv/gacha/` and loads at runtime — no Elixir changes needed for catalog-only updates.

For architecture and pull flow, see [Gacha system](gacha-system.md).

## Quick checklist

**New shared variation:**

1. Add entry to `variations` in `index.json` (keep ≥ 8 total).
2. Optionally set `recipe.printRun.copiesPerCase` for non-even distribution.
3. Restart server (or wait for next catalog load).

**New base character:**

1. Add portrait to `media/<character_id>.png`.
2. Ensure category exists in `index.json` → `categories`.
3. Create `characters/<category_id>/<character_id>.json`.
4. Restart server — stock seeds lazily on first pull/stats call.

## File reference

### `index.json`

```json
{
  "model": "google/gemini-2.5-flash-image",
  "boosterCase": {
    "boxesPerCase": 6,
    "packsPerBox": 36,
    "cardsPerPack": 10
  },
  "categories": [
    { "id": "netrunners", "name": "Netrunners" }
  ],
  "variations": [ ... ]
}
```

| Field | Required | Notes |
|-------|----------|-------|
| `model` | no | OpenRouter image model |
| `boosterCase` | no | Defaults to 6×36×10 = 2,160 cards per character |
| `categories` | yes | UI grouping + manifest validation |
| `variations` | yes | Shared style library; **minimum 8** |

Legacy key `recipes` aliases `variations`.

### Character manifest

`characters/<category_id>/<character_id>.json`:

```json
{
  "id": "cipher_nine",
  "name": "Cipher Nine",
  "category": "netrunners",
  "image": "../../media/cipher_nine.png"
}
```

| Field | Required | Notes |
|-------|----------|-------|
| `id` | yes | Stable slug; used in template ids (`cipher_nine::neon_arcade_runner`) |
| `name` | yes | Display name in UI and prompts |
| `category` | yes | Must match `categories[].id` |
| `image` | yes | Path relative to manifest; PNG/JPEG/WebP |
| `variationIds` | no | Subset of index ids (still ≥ 8) |
| `variations` | no | Inline variation list (≥ 8) |
| `boosterCase` | no | Per-character case override |

**Discovery:** all `characters/**/*.json` files load automatically.

**Portraits:** when the image file exists, the UI serves it at `/gacha/characters/:id/portrait`.

## Print runs (booster case stock)

Each variation has a fixed number of **card slots** per character case.

### Default (even split)

```text
copiesPerCase = total_cards ÷ variation_count
              = 2160 ÷ 8 = 270   (with default case + 8 variations)
```

### Custom print run

Set in the variation recipe:

```json
{
  "id": "neon_arcade_runner",
  "name": "Neon Arcade Runner",
  "recipe": {
    "printRun": { "copiesPerCase": 270 },
    "background": { "description": "dark navy gradient" }
  }
}
```

All `copiesPerCase` values for a character should sum to the case `total_cards`. If omitted, the catalog splits evenly.

Stock is tracked per `(character_id, variation_id)` and restored if generation fails.

## Creating variations (recipes)

```json
{
  "id": "neon_arcade_runner",
  "name": "Neon Arcade Runner",
  "recipe": {
    "background": { "description": "dark navy gradient with faint pixel glow" },
    "costume_visible_region_only": { "description": "tech-jacket collar with neon piping" },
    "accessories": {
      "primary": "neon joystick hair clip",
      "secondary": "D-pad ear cuff"
    },
    "vfx_sfx": { "description": "soft RGB scanline glow" },
    "facial_expression": { "description": "confident gamer grin" }
  }
}
```

### `id` vs `name`

- **`id`** — internal slug; part of template id `character_id::variation_id`
- **`name`** — shown in UI (`Cipher Nine — Neon Arcade Runner`) and woven into prompts

### Recipe sections

| Section key | Prompt label |
|-------------|--------------|
| `background` | Background |
| `costume_visible_region_only` | Costume |
| `accessories` | Accessories |
| `vfx_sfx` | VFX |
| `additional_elements` | Additional elements |
| `facial_expression` | Facial expression |
| `printRun` | (not in prompt — stock config only) |

Prompt prefix (automatic):

```text
Transform this portrait of <character name> into the <variation name> look.
Preserve face identity, bone structure, and pose from the reference image.
```

## Variation assignment strategies

### 1. Shared library (default)

Omit `variationIds` / `variations` on the character — inherits all index variations.

### 2. Curated subset

```json
"variationIds": ["neon_arcade_runner", "holo_drifter", "..."]
```

≥ 8 ids, each must exist in `index.json`.

### 3. Character-exclusive

Inline `variations` array on the manifest (≥ 8 entries). Overrides index library for that character only.

## Adding a category

1. Add to `index.json` → `categories`.
2. Create `characters/<category_id>/`.
3. Point manifests at `"category": "<category_id>"`.

## Adding a base character

1. **Portrait** — `media/nova_shard.png` (square face reference, < 2 MB recommended).
2. **Manifest** — `characters/netrunners/nova_shard.json`.
3. **Verify** — open `/forge/cases`; character appears with full case capacity.

### Current roster (9 characters)

| Character | Category | Portrait file |
|-----------|----------|---------------|
| Cipher Nine | netrunners | `cipher_nine.png` ✓ |
| Signal Ghost | netrunners | — (placeholder in UI) |
| Relay Wisp | netrunners | — |
| Ash Morrow | ronin | — |
| Crimson Blade | ronin | `crimson_blade.png` ✓ |
| Ember Veil | ronin | — |
| Holo Anchor | voidseekers | — |
| Null Tide | voidseekers | — |
| Neon Runner | voidseekers | `neon_runner.png` ✓ |

Characters without a portrait file cannot be pulled until `media/<character_id>.png` exists. The UI still lists them in **All cases** with a placeholder.

### Shared variations (8)

All characters inherit these index variations unless overridden with `variationIds` or inline `variations`:

| id | name |
|----|------|
| `neon_arcade_runner` | Neon Arcade Runner |
| `crimson_samurai` | Crimson Samurai |
| `holo_drifter` | Holo Drifter |
| `void_monk` | Void Monk |
| `glitch_saint` | Glitch Saint |
| `chrome_oracle` | Chrome Oracle |
| `ember_warden` | Ember Warden |
| `spectral_dj` | Spectral DJ |

Only `neon_arcade_runner` sets an explicit `printRun.copiesPerCase` (270); the other seven split the remaining case capacity evenly (270 each with default 2,160-card case).

## Portrait contribution guide

**Roadmap:** [M2 — 6 missing portraits](roadmap.md#portrait-backlog) · **Issue template:** [portrait_contribution.md](../.github/ISSUE_TEMPLATE/portrait_contribution.md)

Reference portraits are required for gacha pulls — OpenRouter uses the PNG as a visual anchor for generation.

### Requirements

| Requirement | Detail |
|-------------|--------|
| **Path** | `backend/priv/gacha/media/<character_id>.png` |
| **Format** | PNG preferred; JPEG/WebP also served |
| **Id match** | Filename must match character `id` in manifest |
| **Aspect** | Square or portrait-oriented; faces readable at card size |
| **Style** | Consistent with existing portraits (Cipher Nine, Neon Runner, Crimson Blade) |

### Steps

1. Pick a character from the [portrait backlog](roadmap.md#portrait-backlog).
2. Add `backend/priv/gacha/media/<character_id>.png`.
3. Confirm manifest: `backend/priv/gacha/characters/<category>/<character_id>.json`.
4. Restart server (`npm run dev`).
5. Verify:
   ```sh
   curl -I http://localhost:4000/gacha/characters/<character_id>/portrait
   ```
6. Sign in → `/forge` → open a pack that includes the character (when on featured banner) or check cases page.
7. Open PR; update roadmap portrait row to **Done**.

### Characters needing portraits

| Character id | Category |
|--------------|----------|
| `relay_wisp` | netrunners |
| `signal_ghost` | netrunners |
| `ash_morrow` | ronin |
| `ember_veil` | ronin |
| `null_tide` | voidseekers |
| `holo_anchor` | voidseekers |

No Elixir changes required for portrait-only PRs.

## Validation rules

| Rule | Error |
|------|-------|
| Index has ≥ 8 variations | `{:insufficient_variations, :index, count}` |
| Each character resolves to ≥ 8 variations | `{:insufficient_variations, character_id, count}` |
| Duplicate variation `id` | `:duplicate_variation` |
| Missing portrait file | `:missing_character_image` (blocks pulls for that character) |
| Invalid JSON | `:invalid_catalog` |

```sh
cd backend && mix test test/gacha_test.exs
```

## Scaling tips

- **Many characters** — one JSON + one PNG per base; stock seeds on demand.
- **Many variations** — centralize in `index.json`; use `printRun` for chase print counts.
- **Featured rotation** — all characters participate in the banner schedule; 3 live at a time.
- **Reset market** — delete `GACHA_DATA_DIR` contents to restore all case stock and clear ownership.

## Prompt debugging

```elixir
# cd backend && iex -S mix
alias AvatarBackend.{CollectionRecipes, Gacha.Catalog}

{:ok, index} = Catalog.load_index()
char = Enum.find(index.characters, &(&1.id == "cipher_nine"))
[v | _] = char.variations

IO.puts CollectionRecipes.recipe_to_prompt(v.name, v.recipe, char.name)
```

## Related

- [Gacha system](gacha-system.md) — pulls, rotation, registry, APIs
- [Roadmap](roadmap.md) — portrait backlog (6 of 9 characters need PNGs)
- [Contributing](contributing.md) — catalog-only contributions without Elixir
- [Development](development.md) — catalog validation via `mix test`
- [Marketplace](marketplace.md) — auction collected instances; LiveView UX and API
