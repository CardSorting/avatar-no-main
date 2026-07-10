# Security

Security model for Galx authentication, authorization, secrets, and production
hardening. This is implementation guidance, not a formal audit.

## Authentication

| Surface | Mechanism |
|---------|-----------|
| Browser and same-origin JSON APIs | Auth.js signed, HTTP-only JWT session cookie |
| Credentials | Email/password; bcrypt cost factor 12 |
| Internal job callbacks | Endpoint-specific bearer secret |

Stable account ids are canonical ownership ids for credits, avatars, batches,
and marketplace records. Server components and protected route handlers resolve
the persisted account on every request and reject deleted or session-revoked
accounts.

See [Authentication and accounts](authentication.md) for account lifecycle,
lockouts, CSRF controls, and session revocation.

## Authorization patterns

| Action | Check |
|--------|-------|
| Open pack / forge | Valid account session |
| Place bid | Authenticated; not seller; sufficient credits |
| Create listing | Authenticated; owns collectible; has generated image |
| Cancel listing | Authenticated seller; zero bids; still active |
| Settle auction | Authenticated (manual); auto-settler in background |
| Browse marketplace | Public |

Domain modules enforce ownership and business rules before mutating state. API
handlers never accept a caller-supplied user id as identity.

## Credits and escrow

Bids escrow credits from the ledger. Outbid users are refunded when a higher bid
lands. Idempotency keys protect supported spend paths from duplicate mutations.

## Secrets

Never commit `.env`, `AUTH_SECRET`, `OPENROUTER_API_KEY`, database credentials,
storage keys, Stripe secrets, or callback secrets. Generate `AUTH_SECRET` with:

```sh
openssl rand -base64 48
```

All application replicas must use the same value. The development fallback is
not suitable for production.

## Production checklist

- Use `STORE_BACKEND=postgres`; the local account file is single-process dev storage.
- Terminate TLS and ensure production cookies are Secure.
- Keep `AUTH_SECRET` stable and out of build artifacts/logs.
- Add centralized/distributed rate limiting when running multiple replicas.
- Restrict database and image-storage credentials to the application identity.
- Protect `/api/internal/*` routes with their documented secrets.
- Run `npm run verify:auth`, `npm run typecheck`, and `npm run build` before deploy.

## Public data

Gacha rotation, recent pulls, marketplace browsing, sale history, listing detail,
and character portraits are intentionally public. Do not put PII in public
listing or collection fields. Historical transaction records can remain after
account deletion to preserve ledger and marketplace integrity.
