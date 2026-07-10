# Documentation

Galx (Avatar Forge) is a Next.js App Router application for prompt-led avatar generation, sealed-case gacha pulls, first-party Auth.js accounts, SSE updates, and a character-centric auction marketplace.

## Start Here

| If you want to... | Read |
|-------------------|------|
| Run the app locally | [Development guide](development.md) |
| Contribute code, content, or docs | [Contributing](contributing.md) |
| Deploy to Azure Container Apps | [Production](production.md) |
| Set up DNS for galx.ai on Cloudflare | [Cloudflare DNS → Azure](cloudflare-dns-azure.md) |
| Fix blank generated avatars / B2 image CDN DNS | [CDN and DNS setup](cdn-dns.md) |
| Review CI | [CI](ci.md) |
| Understand sign-in | [Authentication](authentication.md) |
| Learn gacha pulls and rotation | [Gacha system](gacha-system.md) |
| Add characters or style variations | [Gacha content](gacha-content.md) |
| Integrate batch generation | [Batches API](batches.md) |
| Use or extend marketplace APIs | [Marketplace](marketplace.md) and [Marketplace API](marketplace-api.md) |
| Review security model | [Security](security.md) |

## System Overview

```text
Auth.js (email login) -> Next.js route handlers/server components
                       -> src/lib/gacha
                       -> src/lib/batches -> OpenRouter -> optional B2
                       -> src/lib/marketplace -> src/lib/credits
                       -> src/lib/events -> /api/events/stream
                       -> PostgreSQL (STORE_BACKEND=postgres)
```

## Decommissioned

- **Firebase Auth** → replaced by Auth.js email/password accounts
- **Firestore** → replaced by PostgreSQL (JSONB doc-store + ledger)
- **Cloud Run** → replaced by Azure Container Apps

See [MIGRATION.md](../MIGRATION.md) for the original Elixir → Next.js migration history.
