# Authentication

Galx uses **Firebase Authentication** for identity. The Phoenix backend never stores passwords — it verifies Firebase ID tokens and maps the Firebase UID (`sub` claim) to `user_id` everywhere (gacha ownership, batches, marketplace bids).

## Browser flow (LiveView)

```mermaid
sequenceDiagram
  participant User
  participant Login as LoginLive
  participant Firebase as Firebase Auth JS
  participant API as POST /auth/session
  participant LV as Authenticated LiveView

  User->>Login: email / provider sign-in
  Login->>Firebase: getIdToken()
  Firebase-->>Login: ID token
  Login->>API: { idToken } + CSRF
  API-->>Login: { ok, uid }
  Login->>LV: redirect /forge
  Note over LV: session[:firebase_uid]
```

1. User visits `/login` (guest-only live session — signed-in users redirect to `/forge`).
2. `firebase_auth.js` loads Firebase compat SDK and signs the user in.
3. Client posts the fresh ID token to `POST /auth/session` with the Phoenix CSRF token.
4. `AuthController` verifies the token and stores `firebase_uid`, `id_token`, and `user_email` in the session.
5. Protected routes (`/forge`, `/batches/:id`, etc.) use `LiveUser.on_mount(:require_auth)` and redirect to `/login` when the session is empty.

Sign out: `DELETE /auth/session` drops the session cookie.

### Session fields

| Key | Purpose |
|-----|---------|
| `firebase_uid` | Primary user id for all domain logic |
| `id_token` | Last verified token (optional client refresh) |
| `user_email` | Display in nav when present in token claims |

`FetchSessionUser` plug assigns `@user_id`, `@firebase_uid`, and `@user_email` on every browser request so public pages can show signed-in nav state.

## API flow

Protected JSON routes use the `:firebase_auth` pipeline:

```text
Authorization: Bearer <Firebase ID token>
```

`AvatarBackendWeb.Plugs.FirebaseAuth` extracts the bearer token, calls `AvatarBackend.FirebaseAuth.verify_token/1`, and assigns `user_id` / `firebase_uid` on success. Invalid or missing tokens return **401** `{"error":"Unauthorized"}`.

Routes using this plug include all `/api/batches/*` mutations, gacha watchlist, marketplace sell/bid, and `POST /api/avatar`.

Public JSON (no bearer required): gacha rotation, recent pulls, marketplace browse, character portraits.

## Token verification

| Setting | Default | Behavior |
|---------|---------|----------|
| `VERIFY_FIREBASE_SIGNATURE` | `true` | Full JWKS signature check against Google certs |
| `false` | — | Claim-only decode — **local dev / tests only** |

Server reads Firebase project config from `FIREBASE_PROJECT_ID` or `NEXT_PUBLIC_FIREBASE_PROJECT_ID`. Service account credentials (`GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_JSON`) back `AvatarBackend.FirebaseAdmin` for admin operations when needed.

## Environment variables

Client (injected into LiveView pages):

```text
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID
```

Server (optional aliases fall back to `NEXT_PUBLIC_*`):

```text
FIREBASE_PROJECT_ID
VERIFY_FIREBASE_SIGNATURE
GOOGLE_APPLICATION_CREDENTIALS
FIREBASE_SERVICE_ACCOUNT_JSON
```

See `.env.example` for the full list.

## Route access matrix

| Area | Public browse | Requires auth |
|------|---------------|---------------|
| Landing `/` | Yes | — |
| Marketplace home, closing soon, recent sales, collections, listing detail | Yes | Bid, sell, `/marketplace/my` |
| Gacha rotation API | Yes | Watchlist, opening packs |
| Forge `/forge*` | — | Yes |
| Batch reveal `/batches/:id` | — | Yes |
| `POST /api/avatar` | — | Yes |
| `POST /api/batches` | — | Yes |

## Examples

**Establish browser session (after Firebase client sign-in):**

```sh
curl -X POST http://localhost:4000/auth/session \
  -H "Content-Type: application/json" \
  -d '{"idToken":"'"$FIREBASE_ID_TOKEN"'"}'
```

**Authenticated API call:**

```sh
curl http://localhost:4000/api/gacha/watchlist \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN"
```

**Sign out:**

```sh
curl -X DELETE http://localhost:4000/auth/session \
  -b cookies.txt -c cookies.txt
```

## Testing

Tests use `AvatarBackend.Test.AuthHelpers` to mint or stub tokens. `VERIFY_FIREBASE_SIGNATURE` is disabled in `config/test.exs` so the suite does not call Google JWKS.

```sh
cd backend && mix test test/firebase_auth_test.exs
```

## Related

- [Contributing](contributing.md)
- [Roadmap](roadmap.md)
- [Development guide](development.md) — Firebase setup in `.env`
- [Gacha system](gacha-system.md) — forge requires sign-in
- [Batches API](batches.md) — all batch routes require bearer token
- [Marketplace](marketplace.md) — bids and listings require bearer token; browse/closing soon/recent sales are public
