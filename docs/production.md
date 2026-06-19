# Production Deployment

Running Galx in production with the Next.js app, Firestore persistence, and optional B2 image storage.

For local development see [Development](development.md). For CI see [CI](ci.md).

## Overview

| Concern | Dev / test | Production |
|---------|------------|------------|
| HTTP server | Next.js on `PORT` | Next.js on Cloud Run or equivalent |
| Catalog | `collection/gacha` | Bundled with release artifact |
| Runtime stores | Local JSON under `.tmp` | Firestore with `STORE_BACKEND=firestore` |
| Generated images | `.tmp/generated` | Backblaze B2 via `B2_*` |
| Firebase verification | Can disable locally | Must verify signatures |

## Required Environment Variables

| Variable | Purpose |
|----------|---------|
| `SECRET_KEY_BASE` | HMAC signing for browser session cookie |
| `OPENROUTER_API_KEY` | Image generation |
| `NEXT_PUBLIC_FIREBASE_*` | Browser Firebase client config |
| `FIREBASE_PROJECT_ID` | Server token verification |
| `STORE_BACKEND=firestore` | Firestore persistence |
| `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_JSON` | Firestore/Firebase Admin credentials |

Recommended:

| Variable | Purpose |
|----------|---------|
| `APP_HOST` | Public hostname used by deployment helper |
| `VERIFY_FIREBASE_SIGNATURE` | `true` |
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

## Cloud Run + Firestore Deploy

```sh
npm run deploy:firebase
```

The deploy helper:

1. Loads `.env`.
2. Deploys the repository root to Cloud Run.
3. Applies Firestore rules and indexes.
4. Creates custom domain mappings for `APP_HOST` and `www.APP_HOST`.

## Firestore Notes

Marketplace, batch, registry, stock, saved listing, price history, welfare, and ledger stores support Firestore write-through and cold-start hydration. The ledger appends entries in a Firestore transaction.

## Pre-Flight Checklist

- [ ] `curl https://<host>/health`
- [ ] Sign in at `/login`
- [ ] Open `/forge` and create a pull
- [ ] Check `/api/gacha/rotation`
- [ ] Create a test listing and bid with two Firebase users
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
