# Extending gacha content

This guide covers how to add **base characters**, **style variations** (recipes), and **categories** to the gacha catalog. All content lives under `backend/priv/gacha/` and is loaded at runtime — no Elixir code changes required for catalog-only updates.

For architecture and pull flow, see [Gacha system](gacha-system.md).

## Quick checklist

Adding a new **variation** to the shared library:

1. Add an entry to `variations` in `index.json` (keep total ≥ 8).
2. Restart the server (or rely on next `Catalog.load_index/0` call).
3. Every base character automatically gains the new variation unless overridden.

Adding a new **base character**:

1. Add a portrait to `media/`.
2. Ensure the category exists in `index.json` → `categories`.
3. Create `characters/<category_id>/<character_id>.json`.
4. Restart the server.

## File reference

### `index.json`

Top-level catalog config:

```json
{
  "model": "google/gemini-2.5-flash-image",
  "categories": [
    { "id": "netrunners", "name": "Netrunners" }
  ],
  "variations": [ ... ]
}
```

| Field | Required | Notes |
|-------|----------|-------|
| `model` | no | OpenRouter image model; defaults to `google/gemini-2.5-flash-image` |
| `categories` | yes | Used for UI grouping and character manifest validation |
| `variations` | yes | Shared style library; **minimum 8 entries** |

Legacy key `recipes` is still accepted as an alias for `variations`.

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
| `id` | yes | Stable slug; used in collectible ids (`cipher_nine::neon_arcade_runner`) |
| `name` | yes | Human-facing base name shown in the UI |
| `category` | yes | Must match a `categories[].id` in `index.json` |
| `image` | yes | Path relative to the manifest file; PNG/JPEG/WebP |
| `variationIds` | no | Subset of index variation ids (still need ≥ 8) |
| `variations` | no | Inline variation objects (see below) |

**Discovery:** any `characters/**/*.json` file is loaded automatically. Folder names are organizational only; `category` in the JSON is authoritative.

## Creating variations (recipes)

A variation has three parts:

```json
{
  "id": "neon_arcade_runner",
  "name": "Neon Arcade Runner",
  "recipe": {
    "background": { "description": "dark navy gradient with faint pixel glow noise" },
    "costume_visible_region_only": { "description": "cropped tech-jacket collar with neon piping" },
    "accessories": {
      "primary": "neon joystick hair clip near the temple",
      "secondary": "D-pad ear cuff hugging the ear rim"
    },
    "vfx_sfx": { "description": "soft RGB scanline glow across the cheeks" },
    "additional_elements": { "description": "tiny holographic power-up icons near the temples" },
    "facial_expression": { "description": "confident gamer grin, pixel-reflected pupils" }
  }
}
```

### `id` vs `name`

- **`id`** — internal slug; never shown to users; part of the collectible key.
- **`name`** — display title used in the UI (`Cipher Nine — Neon Arcade Runner`) and woven into the generation prompt.

Choose names that describe the **look**, not the prompt machinery.

### Recipe sections

Sections are optional. `AvatarBackend.CollectionRecipes` turns them into a single prompt:

| Section key | Prompt label | Typical use |
|-------------|--------------|-------------|
| `background` | Background | Scene, gradient, environment |
| `costume_visible_region_only` | Costume | Collar, jacket, armor visible in a portrait crop |
| `accessories` | Accessories | Flat map of accessory keys → string or `{ "description": "..." }` |
| `vfx_sfx` | VFX | Glow, particles, scanlines |
| `additional_elements` | Additional elements | Floating props, HUD elements |
| `facial_expression` | Facial expression | Expression and eye details |

Each section can be:

```json
{ "description": "single prose instruction" }
```

or a map of labeled parts (accessories often use this):

```json
{
  "primary": "neon joystick hair clip",
  "secondary": "D-pad ear cuff"
}
```

The compiler always prepends:

```text
Transform this portrait of <character name> into the <variation name> look.
Preserve face identity, bone structure, and pose from the reference image.
```

So recipes should focus on **style deltas**, not re-describing the whole character.

### Minimal variation

Valid — unused sections are omitted from the prompt:

```json
{
  "id": "crimson_samurai",
  "name": "Crimson Samurai",
  "recipe": {
    "background": { "description": "deep crimson fog with falling embers" },
    "facial_expression": { "description": "stoic focused expression, golden eyes" }
  }
}
```

## Variation assignment strategies

### 1. Shared library (default)

Omit `variationIds` and `variations` on the character manifest. The character inherits **all** entries from `index.json`.

- Best for large uniform pools.
- Adding one variation to `index.json` adds it to every base.

### 2. Curated subset

Reference index variations by id:

```json
{
  "id": "cipher_nine",
  "name": "Cipher Nine",
  "category": "netrunners",
  "image": "../../media/cipher_nine.png",
  "variationIds": [
    "neon_arcade_runner",
    "holo_drifter",
    "glitch_saint",
    "chrome_oracle",
    "ember_warden",
    "spectral_dj",
    "void_monk",
    "crimson_samurai"
  ]
}
```

Rules:

- Every id must exist in `index.json` → `variations`.
- Unknown ids → catalog load error `:unknown_variation`.
- Still need **≥ 8** ids.

### 3. Character-exclusive variations

Define variations inline on the character file:

```json
{
  "id": "cipher_nine",
  "name": "Cipher Nine",
  "category": "netrunners",
  "image": "../../media/cipher_nine.png",
  "variations": [
    {
      "id": "cipher_glitch",
      "name": "Cipher Glitch",
      "recipe": {
        "background": { "description": "broken HUD static" }
      }
    }
  ]
}
```

Inline lists must also contain **≥ 8** variations. Mixing inline `variations` with `variationIds` is not supported — `variations` wins if both are present.

## Adding a category

1. Append to `index.json`:

   ```json
   { "id": "synthetics", "name": "Synthetics" }
   ```

2. Create the folder `characters/synthetics/`.

3. Add character manifests with `"category": "synthetics"`.

## Adding a base character

1. **Portrait** — place image in `media/`, e.g. `media/nova_shard.png`.
   - Use a clear face reference; generation preserves identity from this image.
   - Square or portrait crop works best.

2. **Manifest** — `characters/<category>/nova_shard.json`:

   ```json
   {
     "id": "nova_shard",
     "name": "Nova Shard",
     "category": "netrunners",
     "image": "../../media/nova_shard.png"
   }
   ```

3. **Verify** — restart the server and open `/`. Pool size increases by the character's variation count (8+ by default).

Collectible ids use `id` slugs only. Display names come from `name` fields.

## Validation rules

The catalog loader enforces:

| Rule | Error |
|------|-------|
| `index.json` has ≥ 8 variations | `{:insufficient_variations, :index, count}` |
| Each character resolves to ≥ 8 variations | `{:insufficient_variations, character_id, count}` |
| Duplicate variation `id` in one list | `:duplicate_variation` |
| Missing portrait file | `:missing_character_image` |
| Invalid JSON shape | `:invalid_catalog` |
| No characters discovered | `:empty_catalog` |

Run tests after large catalog changes:

```sh
cd backend && mix test test/gacha_test.exs
```

## Scaling tips

- **Many characters** — one JSON file per base; images stay in `media/`. Manifests are cheap to add in bulk.
- **Many variations** — keep them in `index.json` for a single shared library; avoid duplicating recipe JSON across character files unless a look is truly exclusive.
- **Large images** — reference portraits are read once per pull and encoded as data URLs. Keep files reasonable (< 2 MB recommended).
- **Reset market** — delete `backend/tmp/gacha/registry.json` during development to return all collectibles to the pool.

## Example: add a ninth variation

Edit `backend/priv/gacha/index.json` and append:

```json
{
  "id": "prism_knight",
  "name": "Prism Knight",
  "recipe": {
    "background": { "description": "iridescent white void with soft prismatic caustics" },
    "costume_visible_region_only": { "description": "faceted crystal pauldron edge at the shoulder" },
    "facial_expression": { "description": "determined calm, rainbow catchlights in the eyes" }
  }
}
```

All 9 base characters immediately offer 9 variations each → **81** total collectibles (minus any already collected).

## Example: character-only pool

For a limited-edition base that should **not** inherit the global library, supply eight inline variations on that manifest only. Other characters remain unaffected.

## Prompt debugging

To inspect the compiled prompt without pulling:

```elixir
# in `cd backend && iex -S mix`
alias AvatarBackend.{CollectionRecipes, Gacha.Catalog}

{:ok, c} = Catalog.load_character("cipher_nine")
[v | _] = c.variations
IO.puts CollectionRecipes.recipe_to_prompt(v.name, v.recipe, c.name)
```

Compare output against what you want before committing large recipe batches.
