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

3. Start the Elixir backend:

   ```sh
   npm run dev:backend
   ```

   The backend listens on `http://localhost:4000` and exposes:

   - `GET /health`
   - `POST /api/avatar`

4. Start the Next.js frontend in another terminal:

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
