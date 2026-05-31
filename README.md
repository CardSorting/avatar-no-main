<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Avatar Forge

This repo is split into a Next.js frontend and an Elixir backend.

View your app in AI Studio: https://ai.studio/apps/c97bc6f2-5433-4925-81cf-c78fb451b912

## Apps

- `app/`, `components/`, `src/`, `services/storageService.ts`: Next.js frontend.
- `backend/`: Elixir HTTP backend for Cloudflare image generation and editing.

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
   ```

3. Start both apps:

   ```sh
   npm run dev
   ```

   This starts the Elixir backend first, waits for `GET /health`, then starts Next.js.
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
   - `POST /api/avatar`

Run the frontend only:

   ```sh
   npm run dev:frontend
   ```

   The frontend calls `http://localhost:4000/api/avatar` by default. Override it with:

   ```sh
   NEXT_PUBLIC_AVATAR_API_URL="http://localhost:4000/api/avatar" npm run dev:frontend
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
