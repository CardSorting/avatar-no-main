# Authentication and accounts

Galx uses Auth.js (NextAuth v4) with email/password credentials. Passwords are
hashed with bcrypt and never returned to the browser. The same account behavior
works with the local file backend and PostgreSQL.

## User journeys

- `/login` provides both sign-in and account creation. Successful authentication
  honors a same-site `callbackUrl` and otherwise continues to `/forge`.
- `/account` lets a signed-in user update their display name or email, rotate
  their password, and delete their account.
- Email changes require the current password. Password changes invalidate all
  existing sessions and return the current browser to sign-in.
- Deleted users fail session validation immediately, even when an old signed JWT
  cookie still exists.

## Identity model

Every account has a stable random `id`. Domain ownership (credits, avatars,
collections, bids, and listings) uses this id—not the email address—so changing
an email does not orphan user data.

Existing PostgreSQL users are migrated lazily: the former email identity is
backfilled as the stable id to preserve all existing ownership references. New
accounts receive UUIDs.

## Sessions

Auth.js issues a signed, HTTP-only, SameSite=Lax JWT session cookie. Production
cookies are Secure. The session lasts seven days and includes the stable user id
and an account `authVersion`.

Server components and API guards resolve the account from storage on every
request. A missing account or mismatched `authVersion` is unauthenticated. This
allows deletion and password changes to revoke JWT sessions without maintaining
a separate server-side session table.

Browser requests to authenticated JSON endpoints use the session cookie; there
is no Firebase bearer-token flow. Protected APIs return `401` with
`{"error":"Not authenticated"}` when no valid account session is present.

## Persistence

| Backend | Account storage |
|---------|-----------------|
| `STORE_BACKEND=file` (default) | `.tmp/auth/users.json` |
| `STORE_BACKEND=postgres` | `users` table, created/migrated lazily |

Set `AUTH_DATA_FILE` to override the local account-file path. The local file is
written atomically with owner-only permissions and is development storage, not a
multi-instance production database.

## Security controls

- bcrypt cost factor 12
- Auth.js CSRF protection for credential callbacks
- same-origin validation on custom account mutations
- per-IP rate limits for registration and credential callbacks
- per-account lockout for 15 minutes after ten failed password checks
- constant-cost dummy password verification for unknown emails
- generic credential errors to limit account enumeration
- stable session secret via `AUTH_SECRET` (or `NEXTAUTH_SECRET`)

Registration returns a conflict for an existing email so a user receives useful
feedback during account setup. Production deployments should add centralized
rate limiting if they run more than one application replica; the bundled limiter
is process-local.

## Routes

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/auth/register` | `POST` | Create an account |
| `/api/auth/[...nextauth]` | Auth.js | Sign-in, sign-out, session, CSRF |
| `/api/account/profile` | `PATCH` | Update name/email |
| `/api/account/password` | `PUT` | Change password and revoke sessions |
| `/api/account` | `DELETE` | Delete the account login/profile |

Account deletion removes authentication and profile data. Public marketplace
transaction records may remain so historical sales and ledger integrity are not
silently rewritten.

## Configuration

```env
# Generate with: openssl rand -base64 48
AUTH_SECRET=replace-with-a-stable-secret

# Production
STORE_BACKEND=postgres
DATABASE_URL=postgresql://user:password@host:5432/galx

# Optional canonical deployment URL
NEXTAUTH_URL=https://example.com
```

Never use the built-in development secret in production. Every replica must use
the same secret or sessions will fail when traffic moves between instances.

## Verification

```sh
npm run verify:auth
npm run typecheck
npm run build
```

`verify:auth` uses a temporary file store and covers account creation,
duplicates, credentials, stable ids, profile updates, password rotation,
lockout/reset, and deletion.
