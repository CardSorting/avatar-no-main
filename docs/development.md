# Development Guide

Local setup, scripts, verification, and common troubleshooting for Galx.

## Prerequisites

- Node.js 22+
- Firebase project for sign-in and API auth
- OpenRouter API key for real image generation

## First-Time Setup

```sh
cp .env.example .env
# Edit .env: OPENROUTER_API_KEY, NEXT_PUBLIC_FIREBASE_*
npm install
npm run dev
```

Open `http://localhost:3000`.

## Project Layout

```text
avatar-no-main/
  package.json
  src/app/              # Next.js pages and route handlers
  src/components/       # React components
  src/lib/              # Domain logic, stores, integrations
  collection/gacha/     # Gacha catalog JSON and portraits
  scripts/              # Content, deploy, and verification helpers
  docs/
```

## npm Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Start built Next.js app |
| `npm run typecheck` | TypeScript check |
| `npm run trigger:collection` | POST a programmatic collection batch |
| `npm run sync:gacha` | Expand collection recipes and refresh `collection/gacha` |
| `npm run generate:mystery-placeholders` | Generate placeholder portrait PNGs |
| `npm run apply:mystery-placeholders` | Apply generated placeholder portraits |
| `npm run deploy:firebase` | Deploy Cloud Run service plus Firestore rules/indexes |

## Environment Variables

See `.env.example` for the authoritative list. Common local values:

| Variable | Required locally | Notes |
|----------|------------------|-------|
| `OPENROUTER_API_KEY` | For real images | Use `OPENROUTER_MOCK=1` for offline generation tests |
| `NEXT_PUBLIC_FIREBASE_*` | For sign-in | Firebase web client config |
| `PORT` | No | Next defaults to 3000 |
| `SECRET_KEY_BASE` | Recommended | HMAC signing secret for session cookie |
| `GACHA_DATA_DIR` | No | Default `.tmp/gacha` |
| `LEDGER_DATA_DIR` | No | Default `.tmp/ledger` |
| `GENERATED_DIR` | No | Default `.tmp/generated` |
| `VERIFY_FIREBASE_SIGNATURE` | No | Set `false` only for local claim-only token checks |

Production additionally needs Firestore credentials when `STORE_BACKEND=firestore`.

## Verification

```sh
npm run typecheck
npm run build
```

Targeted verification scripts:

```sh
OPENROUTER_MOCK=1 npx tsx scripts/verify-generation.mts
npx tsx scripts/verify-marketplace.mts
npx tsx scripts/verify-welfare.mts
npx tsx scripts/verify-events.mts
OPENROUTER_MOCK=1 npx tsx scripts/verify-orchestration.mts
OPENROUTER_MOCK=1 npx tsx scripts/verify-batch-recovery.mts
npx tsx scripts/verify-programmatic.mts
```

## Resetting Local State

| Data | Location | Reset |
|------|----------|-------|
| Gacha registry, stock, watchlists | `GACHA_DATA_DIR` | Delete `.tmp/gacha` |
| Credits | `LEDGER_DATA_DIR` | Delete `.tmp/ledger` |
| Generated images | `GENERATED_DIR` | Delete `.tmp/generated` |

```sh
npm run clean
```

## Common Issues

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Redirect to `/login` on protected pages | No session | Sign in at `/login`; check Firebase env vars |
| API returns 401 | Missing or expired bearer token | Refresh Firebase ID token |
| Pull fails “reference image missing” | Portrait PNG absent | Add `collection/gacha/media/<id>.png` |
| No generated images | Missing `OPENROUTER_API_KEY` | Set key or use `OPENROUTER_MOCK=1` |
| Avatar pull completes but image blank | Wrong CDN path and/or stale batch URL; SSE event mismatch (fixed in app) | [Root cause checklist](cdn-dns.md#root-cause-checklist-investigated); restart dev server; or comment out `B2_*` for local `/generated/` URLs |
| Marketplace empty after restart | Local file store reset or not seeded | Create listings through `/marketplace/sell` or API |

## Manual QA

After marketplace, forge, auth, or layout changes, spot-check:

| Route | What to verify |
|-------|----------------|
| `/` | Featured banner, pull feed, links |
| `/login` | Firebase sign-in and session creation |
| `/forge` | Pull button, welfare meters, batch redirect |
| `/forge/collection` | Generating, owned, listed states |
| `/marketplace` | Browse cards, signed-in/guest states |
| `/marketplace/characters/:id` | Listings and price history |
| `/marketplace/my` | Activity tabs |
| `/marketplace/sell` | Sellable inventory and listing creation |
| `/batches/:id` | SSE/poll progress and terminal state |
