<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Avatar Forge

This repo is split into a Next.js frontend and an Elixir backend.

View your app in AI Studio: https://ai.studio/apps/c97bc6f2-5433-4925-81cf-c78fb451b912

## Apps

- `app/`, `components/`, `src/`, `services/storageService.ts`: Next.js frontend.
- `backend/`: Elixir/Phoenix backend for Cloudflare image generation, editing, billing, and realtime (Phoenix PubSub + Channels) on a single endpoint.

## Run Locally

**Prerequisites:** Node.js, Elixir 1.18+ / Erlang OTP 27+

1. Install frontend dependencies:

   ```sh
   npm install
   ```

2. Set backend environment variables:

   ```sh
   export CLOUDFLARE_ACCOUNT_ID="your-account-id"
   export CLOUDFLARE_API_TOKEN="your-api-token"
   export FIREBASE_PROJECT_ID="shopmore-1e34b"
   export FIREBASE_API_KEY="your-firebase-web-api-key"
   export FRONTEND_ORIGIN="http://localhost:3000"
   ```

3. Start both apps:

   ```sh
   npm run dev
   ```

   This starts the Elixir backend first, waits for `GET /health`, then starts Next.js.
   `npm run dev` loads `.env` before spawning the backend so Firebase token verification and the frontend use the same project settings.
   Press `Ctrl-C` once to stop both services.

   The frontend runs at `http://localhost:3000` and calls `http://localhost:4000/api/avatar` by default.
   On start, the dev script releases any existing Next.js dev server for this repo plus stale listeners on the requested backend and frontend ports before launching services.
   On `Ctrl-C`, it stops both services and verifies those ports are closed. Set `DEV_CLEAN_PORTS=0` to disable automatic port cleanup.
   If either requested port is still busy and you did not pin it with an environment variable, the dev script picks the next free port.
   Override ports or API target with:

   ```sh
   PORT=4000 NEXT_PORT=3000 NEXT_PUBLIC_AVATAR_API_URL="http://localhost:4000/api/avatar" npm run dev
   ```

## Individual Apps

Run the backend only:

   ```sh
   npm run dev:backend
   ```

   The backend listens on `http://localhost:4000` and exposes:

   - `GET /health`
   - `POST /api/avatar` with a Firebase ID token in `Authorization: Bearer <token>`
   - `POST /api/billing/checkout` for Stripe Checkout session creation
   - `POST /api/billing/webhook` for Stripe fulfillment webhooks
   - `GET /socket` (WebSocket) for realtime Phoenix Channels

   Local Stripe webhook forwarding:

   ```sh
   stripe listen --forward-to localhost:4000/api/billing/webhook
   ```

Run the frontend only:

   ```sh
   npm run dev:frontend
   ```

   The frontend calls `http://localhost:4000/api/avatar` by default. Override it with:

   ```sh
   NEXT_PUBLIC_AVATAR_API_URL="http://localhost:4000/api/avatar" npm run dev:frontend
   ```

## Realtime (Phoenix PubSub + Channels)

Realtime updates flow from business logic through Phoenix PubSub to browser clients:

```
User action -> AvatarBackend.Avatar (context) -> AvatarBackend.Events.broadcast/3
            -> Phoenix.PubSub (AvatarBackend.PubSub) -> Phoenix Channel -> Next.js client -> UI update
```

- **Internal bus**: `AvatarBackend.Events` wraps `Phoenix.PubSub` (`subscribe/1`, `unsubscribe/1`, `broadcast/3`) and provides topic helpers (`user:{uid}`, `generation:{id}`, `project:{id}`, `dream:{id}`).
- **Socket auth**: `AvatarBackendWeb.UserSocket` verifies the Firebase ID token (passed as a connect param) with the existing verifier and stores `firebase_uid` on the socket. No second auth system, no Phoenix sessions.
- **Channels**: `UserChannel` authorizes `user:{uid}` by matching the verified uid. `ResourceChannel` authorizes `generation|project|dream` joins through `AvatarBackend.Authz`, which reads the backing Firestore document with the user's ID token so Firestore Security Rules are the gate. Unauthorized joins are rejected.
- **Domain events**: the avatar pipeline emits `generation_started`, `generation_completed`, and `generation_failed` on both the user and generation topics. (`generation_progress` is reserved for asynchronous generation.)
- **Frontend**: `src/infrastructure/realtime/socketClient.ts` is a minimal Phoenix JS client; `components/realtime/GenerationRealtime.tsx` is a tiny Client Component dropped into Server Component pages. It joins `user:{uid}`, updates local state on progress, and calls `router.refresh()` on completion/failure to revalidate server-rendered data.

Configure the client socket URL (defaults to the backend origin with a `/socket` path):

```sh
NEXT_PUBLIC_REALTIME_URL="ws://localhost:4000/socket"   # use wss:// in production
```

## Build

```sh
npm run build:backend
npm run build:frontend
```

Or build both:

```sh
npm run build
```

## Cleanup

Remove generated build and test artifacts:

```sh
npm run clean
```

## Security Model

The avatar API uses a layered trust boundary between the Next.js frontend, Elixir backend, and Firebase:

- **Frontend auth**: Firebase Auth issues ID tokens. The frontend sends `Authorization: Bearer <token>` to the backend and never writes credit balances to Firestore for signed-in users.
- **Backend verification**: The Elixir backend validates JWT claims (issuer, audience, expiry, auth session age, anonymous provider rejection, unverified email rejection) and confirms tokens with Firebase Identity Toolkit before accepting requests.
- **Credit authority**: Credits are reserved atomically in Firestore by the backend before Cloudflare generation runs. The API response returns the authoritative `creditsRemaining` balance; the frontend must not deduct credits locally.
- **Service account (production)**: Set `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_JSON` so the backend uses a Firebase service account for Firestore credit writes instead of forwarding user ID tokens. Production releases enable `strict_production_hardening` and will fail startup if the service account, API key, project ID, or explicit `FRONTEND_ORIGIN` are missing.
- **Idempotency**: The frontend sends an `Idempotency-Key` header on avatar API requests to prevent duplicate credit charges on network retries. Failed requests release the key server-side so clients can safely retry; production requires the header.
- **CORS (production)**: Browser requests must include an `Origin` header matching `FRONTEND_ORIGIN` when `require_browser_origin` is enabled.
- **Signed-in only**: Dashboard and avatar generation require Firebase Auth (no anonymous sessions), a verified email when present on the token, and a completed Firestore onboarding profile. Profile email must match the auth account; Firestore rules enforce this on create.
- **Route guards**: `useFirebaseSession` centralizes auth/profile state. Direct `/dashboard` access redirects to onboarding when no profile exists; discovery feed mutations require sign-in.
- **Storage**: Avatar and community writes go to Firestore only — IndexedDB fallbacks were removed.
- **Idempotency replay**: Successful avatar API responses are cached server-side by `Idempotency-Key`. Retries return the same `imageUrl` and `creditsRemaining` with `idempotentReplay: true` instead of charging twice.
- **Firebase App Check**: Optional in development; enforce in production with `APP_CHECK_ENFORCE=true`, a reCAPTCHA v3 site key, and service account verification on the backend.
- **Stripe billing**: Plan upgrades and credit top-ups go through Stripe Checkout. The backend webhook updates Firestore subscription/credits via the service account — the frontend never writes tier or credit increases.
- **Legacy removed**: Deprecated reducer hook, `SaasOrchestrator`, and client-side subscription storage adapters were deleted.
- **Production hardening**: Set `FRONTEND_ORIGIN` to your exact frontend origin, keep `VERIFY_FIREBASE_SIGNATURE=true`, configure a Firebase service account, and deploy `firestore.rules` with `firebase deploy --only firestore:rules`.
- **Realtime / socket security**: The Phoenix endpoint validates the WebSocket `Origin` via `check_origin` (locked to `FRONTEND_ORIGIN` in production). Every socket connection re-verifies a fresh Firebase ID token, and every channel join is authorized per-topic (uid match or Firestore read), so clients cannot subscribe to data they do not own.

## Production Deployment

- **Signing secret**: Set `SECRET_KEY_BASE` (generate with `cd backend && mix phx.gen.secret`). Production startup raises if it is missing.
- **Host + origin**: Set `PHX_HOST` and `FRONTEND_ORIGIN`; the endpoint serves on `PORT` (default 4000) via Bandit and locks `check_origin` to the frontend origin. Terminate TLS at your load balancer and use `wss://` for the socket.
- **Load balancer**: Must allow WebSocket upgrades and long-lived connections; health check `GET /health`. Sticky sessions are not required for a single node.
- **Scaling**: `Phoenix.PubSub` uses the in-VM PG adapter and gossips across connected BEAM nodes — add `libcluster` to form a cluster for multi-node deployments. No Redis required.
- **Tuning**: Adjust `websocket: [timeout: ..., max_frame_size: ...]` on the socket as needed; clients reconnect automatically with a refreshed Firebase token.
