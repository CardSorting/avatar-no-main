# Documentation

Galx (Avatar Forge) is a Next.js App Router application for prompt-led avatar generation, sealed-case gacha pulls, Firebase authentication, SSE updates, and a character-centric auction marketplace.

## Start Here

| If you want to... | Read |
|-------------------|------|
| Run the app locally | [Development guide](development.md) |
| Contribute code, content, or docs | [Contributing](contributing.md) |
| Deploy to production | [Production](production.md) |
| Fix blank generated avatars / CDN DNS | [CDN and DNS setup](cdn-dns.md) |
| Review CI | [CI](ci.md) |
| Understand sign-in | [Authentication](authentication.md) |
| Learn gacha pulls and rotation | [Gacha system](gacha-system.md) |
| Add characters or style variations | [Gacha content](gacha-content.md) |
| Integrate batch generation | [Batches API](batches.md) |
| Use or extend marketplace APIs | [Marketplace](marketplace.md) and [Marketplace API](marketplace-api.md) |
| Review security model | [Security](security.md) |

## System Overview

```text
Firebase Auth -> Next.js route handlers/server components
              -> src/lib/gacha
              -> src/lib/batches -> OpenRouter -> optional B2
              -> src/lib/marketplace -> src/lib/credits
              -> src/lib/events -> /api/events/stream
```

Catalog content lives in `collection/gacha`. Mutable local state defaults to `.tmp`.

## Runtime Stores

| Concern | Dev / test | Production |
|---------|------------|------------|
| Gacha registry, stock, watchlist | JSON under `GACHA_DATA_DIR` | Firestore when `STORE_BACKEND=firestore` |
| Batch state | JSON under `GACHA_DATA_DIR` | Firestore |
| Credits ledger | JSONL under `LEDGER_DATA_DIR` | Firestore |
| Marketplace auctions | JSON under `GACHA_DATA_DIR` | Firestore |
| Generated images | `GENERATED_DIR` | B2 when configured |

## Test And Build

```sh
npm run typecheck
npm run build
```

Targeted verification scripts live in `scripts/verify-*.mts`.

## Related

- [Development](development.md)
- [Contributing](contributing.md)
- [Production](production.md)
- [Authentication](authentication.md)
- [Gacha system](gacha-system.md)
- [Batches API](batches.md)
- [Marketplace](marketplace.md)
