# Security

Security model for Galx: authentication, authorization, secrets, and production hardening. Not a formal audit — see [Roadmap](roadmap.md) for observability and compliance work.

## Authentication

| Surface | Mechanism |
|---------|-----------|
| Browser LiveView | Firebase sign-in → `POST /auth/session` → signed Phoenix session cookie |
| JSON API | `Authorization: Bearer <Firebase ID token>` |
| Internal job callbacks | Optional `BATCH_WEBHOOK_SECRET` (batches only) |

Firebase UIDs (`sub` claim) are the canonical `user_id` for ownership, bids, and ledger entries.

→ [Authentication](authentication.md)

## Authorization patterns

| Action | Check |
|--------|-------|
| Open pack / forge | Valid session or bearer |
| Place bid | Authenticated; not seller; sufficient credits |
| Create listing | Authenticated; owns collectible; has generated image |
| Cancel listing | Authenticated seller; zero bids; still active |
| Settle auction | Authenticated (manual); auto-settler in background |
| Browse marketplace | Public — no token required |

Domain modules enforce rules (`:not_owner`, `:cannot_bid_on_own_auction`, etc.) before mutating state. Controllers map atoms to HTTP status codes — see [Marketplace API — Error catalog](marketplace-api.md#error-catalog).

## Credits and escrow

Bids **escrow credits** from the ledger. Outbid users are refunded when a higher bid lands. Production enables `require_spend_request_id: true` to reduce duplicate-spend races.

→ [ADR 003 — credits escrow](decisions/003-credits-escrow-for-bids.md)

## Secrets handling

**Never commit:**

- `.env` with real keys
- Firebase service account JSON
- `OPENROUTER_API_KEY`
- `SECRET_KEY_BASE`
- `BATCH_WEBHOOK_SECRET`

Use `.env.example` as the template. CI runs tests without repository secrets.

Contributors: see [Contributing — Pull request checklist](contributing.md#pull-request-checklist).

## Production hardening

From `config/prod.exs`:

| Flag | Effect |
|------|--------|
| `strict_production_hardening: true` | Stricter runtime checks |
| `VERIFY_FIREBASE_SIGNATURE` | Must be `true` — verify JWT signatures against Google JWKS |
| `require_spend_request_id: true` | Idempotent credit spends |

Do not disable signature verification in production.

## Public data exposure

These endpoints are intentionally unauthenticated:

- Gacha rotation and recent pulls (community feed)
- Marketplace browse, discover, recent sales, listing detail
- Character portraits
- `GET /health`
- `GET /api/marketplace/openapi`

Listing detail exposes seller UID and bid counts — by design for transparency. Do not put PII in listing titles or descriptions.

## Firestore access

Production marketplace, batches, and ledger use Firestore via service account credentials on the server. Clients never receive Firestore credentials — only Firebase Auth tokens and HTTP API responses.

→ [Production — Firestore layout](production.md#firestore-layout)

## Reporting issues

Use the [bug report template](../.github/ISSUE_TEMPLATE/bug_report.md). For sensitive security findings, contact maintainers privately rather than opening a public issue with exploit details.

## Related

- [Authentication](authentication.md)
- [Production](production.md)
- [Marketplace API](marketplace-api.md)
- [Roadmap — Platform](roadmap.md#platform--production--planned)
