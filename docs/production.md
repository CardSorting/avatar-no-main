# Production Deployment

Running Galx in production with the Next.js app, PostgreSQL persistence, and optional B2 image storage.

For local development see [Development](development.md). For CI see [CI](ci.md).

## Overview

| Concern | Dev / test | Production |
|---------|------------|------------|
| HTTP server | Next.js on `PORT` | Next.js on Azure Container Apps or equivalent |
| Catalog | `collection/gacha` | Bundled with release artifact |
| Runtime stores | Local JSON under `.tmp` | PostgreSQL with `STORE_BACKEND=postgres` |
| Generated images | `.tmp/generated` | Backblaze B2 via `B2_*` |
| Accounts | `.tmp/auth/users.json` | PostgreSQL `users` table |

## Required Environment Variables

| Variable | Purpose |
|----------|---------|
| `AUTH_SECRET` | Auth.js JWT session signing/encryption |
| `OPENROUTER_API_KEY` | Image generation |
| `STORE_BACKEND=postgres` | PostgreSQL persistence |
| `DATABASE_URL` | PostgreSQL connection string |

Recommended:

| Variable | Purpose |
|----------|---------|
| `APP_HOST` | Public hostname used by deployment helper |
| `B2_*` | CDN-backed generated image storage — see [CDN and DNS setup](cdn-dns.md) |
| `SETTLE_CRON_SECRET` | Protect `/api/internal/settle` |

Generate a session secret with:

```sh
openssl rand -base64 48
```

## Build And Run

```sh
npm run build
npm run start
```

## Azure deployment

```sh
bash scripts/deploy-azure.sh
```

The application lazily creates and migrates its PostgreSQL tables on first use.

## Pre-Flight Checklist

- [ ] `curl https://<host>/health`
- [ ] Sign in at `/login`
- [ ] Open `/forge` and create a pull
- [ ] Check `/api/gacha/rotation`
- [ ] Create a test listing and bid with two accounts
- [ ] Confirm generated images use B2 URLs in production ([CDN/DNS checklist](cdn-dns.md#verify-the-setup))
- [ ] Confirm `/api/internal/settle` is protected by `SETTLE_CRON_SECRET`

## Gacha Catalog Deploys

Character JSON and portraits under `collection/gacha/` ship with the release artifact. Rebuild and redeploy after catalog changes.

## Related

- [Development](development.md)
- [CDN and DNS setup](cdn-dns.md)
- [Authentication](authentication.md)
- [Marketplace](marketplace.md)
- [CI](ci.md)
