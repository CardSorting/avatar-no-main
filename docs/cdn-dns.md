# CDN and DNS Setup (Generated Avatars)

Generated avatars upload to **Backblaze B2** via the S3-compatible API. Browsers load them from a **public CDN hostname** (`B2_PUBLIC_URL`), not from the Next.js app.

If DNS or the CDN origin is misconfigured, pulls can **complete successfully** while images stay blank — the registry stores a CDN URL that never resolves or returns 404.

## Root cause checklist (investigated)

Use this when generation **succeeds** but the image never appears.

| Check | What we found | Resolution |
|-------|---------------|------------|
| DNS for `cdn.galx.ai` | Resolves to Cloudflare (`104.18.x.x`) when CNAME is proxied | Add CNAME → `fXXX.backblazeb2.com` ([below](#dns-setup--cloudflare--custom-domain-recommended)) |
| CDN URL path | `https://cdn.galx.ai/avatars/…` → **404**; `https://cdn.galx.ai/file/<bucket>/avatars/…` → **200** | App now writes the `/file/<bucket>/` path; restart server so persisted batch/registry URLs upgrade on load |
| SSE reveal events | Orchestrator emits `avatar_completed`; UI previously listened only for `generation_completed` | Fixed in `useEventStream` + pack/batch reveal components — live updates now fire |
| Local dev without CDN | `.env` has `B2_*` but you are on `localhost` | Comment out `B2_*` to use `/generated/` URLs ([Skip CDN in local dev](#skip-cdn-in-local-dev)) |

Quick verification after a pull (replace with a real key from your batch):

```sh
curl -sI "https://cdn.galx.ai/file/printeregg/avatars/<uid>/<file>.png" | head -3
# Expect: HTTP/2 200 + content-type: image/png
```

For local development without a CDN, see [Skip CDN in local dev](#skip-cdn-in-local-dev) below.

## How URLs are built

After a forge pull or batch job finishes, the app stores a URL like:

```text
https://cdn.galx.ai/file/<B2_BUCKET>/avatars/<uid>/<request-id>.png
```

Example (bucket `printeregg`):

```text
https://cdn.galx.ai/file/printeregg/avatars/p85ZnF4jbXQEnxZYo4l6vDFhogT2/batch_abc_job_xyz.png
```

| Variable | Role |
|----------|------|
| `B2_ENDPOINT` | S3 API host the **server** uses to `PUT` objects (e.g. `https://s3.us-east-005.backblazeb2.com`) |
| `B2_REGION` | SigV4 region matching the endpoint (e.g. `us-east-005`) |
| `B2_BUCKET` | Bucket name (object key prefix in public URLs) |
| `B2_KEY_ID` / `B2_APP_KEY` | Application key with **read + write** on the bucket |
| `B2_PUBLIC_URL` | Bare CDN root (e.g. `https://cdn.galx.ai`) — app appends `/file/<bucket>/avatars/...` |

If your CDN origin is already scoped to the bucket path, set a **scoped** public base instead:

```env
B2_PUBLIC_URL=https://cdn.galx.ai/file/printeregg
```

The app then appends only `/avatars/<uid>/<file>.png`.

## Architecture

```text
Browser ──GET──► cdn.galx.ai/file/<bucket>/avatars/...
                      │
                      ▼ (DNS → Cloudflare or B2)
                 Backblaze B2 bucket

Next.js server ──PUT──► s3.<region>.backblazeb2.com/<bucket>/avatars/...
     (OpenRouter → image bytes → B2 upload)
```

Upload and download use different hostnames. **Both** must work: upload credentials for the server, public read + DNS for the CDN hostname.

## Prerequisites (Backblaze B2)

1. **Create a bucket** (e.g. `printeregg`) in the same region as `B2_ENDPOINT`.
2. **Create an Application Key** with access to that bucket (read + write).
3. **Allow public downloads** for generated objects:
   - Either set the bucket to **Public**, or
   - Add a bucket rule that makes the `avatars/` prefix publicly readable.
4. Note the bucket’s **Friendly URL** host from the B2 console — it looks like:
   ```text
   https://f005.backblazeb2.com
   ```
   Downloads use the path `/file/<bucket>/<key>` on that host.

Official reference: [Deliver public B2 content through Cloudflare](https://www.backblaze.com/docs/cloud-storage-deliver-public-backblaze-b2-content-through-cloudflare-cdn).

## DNS setup — Cloudflare + custom domain (recommended)

Use this when `B2_PUBLIC_URL` is a subdomain of a domain you control (e.g. `https://cdn.galx.ai`).

### 1. Add the DNS record

In the **Cloudflare dashboard** for `galx.ai` (or your apex domain):

| Type | Name | Target | Proxy |
|------|------|--------|-------|
| `CNAME` | `cdn` | `f005.backblazeb2.com` | Proxied (orange cloud) |

Replace `f005` with the **Friendly URL** prefix from your bucket’s B2 console (each account/bucket may differ).

- **Name** `cdn` creates `cdn.galx.ai`.
- **Proxied** enables Cloudflare CDN caching and TLS for your subdomain.
- Do **not** point `cdn` at the S3 endpoint (`s3.us-east-005.backblazeb2.com`); that host is for API uploads only.

### 2. Match the origin path

Cloudflare forwards the request path to B2 unchanged. A browser request:

```text
GET https://cdn.galx.ai/file/printeregg/avatars/…/….png
```

must reach B2 as:

```text
GET https://f005.backblazeb2.com/file/printeregg/avatars/…/….png
```

No extra rewrite rules are needed when `B2_PUBLIC_URL` is a bare root (`https://cdn.galx.ai`) and the app emits the `/file/<bucket>/…` path (default).

### 3. TLS

Cloudflare terminates HTTPS for `cdn.galx.ai`. Set SSL mode to **Full** or **Full (strict)** in Cloudflare → SSL/TLS. B2 serves valid certificates on the Friendly URL host.

### 4. Environment variables

```env
B2_ENDPOINT=https://s3.us-east-005.backblazeb2.com
B2_REGION=us-east-005
B2_BUCKET=printeregg
B2_KEY_ID=<application-key-id>
B2_APP_KEY=<application-key-secret>
B2_PUBLIC_URL=https://cdn.galx.ai
```

Redeploy or restart the app after changing `B2_*` values.

## Alternative — B2 Friendly URL only (no custom CDN)

For staging or quick tests without custom DNS:

```env
B2_PUBLIC_URL=https://f005.backblazeb2.com
```

The app still produces:

```text
https://f005.backblazeb2.com/file/printeregg/avatars/…
```

No `cdn.*` CNAME required; use this to confirm B2 uploads and public read work before adding Cloudflare.

## Skip CDN in local dev

While developing on `localhost`, you do **not** need a working `cdn.*` hostname if you skip B2 entirely:

1. Comment out all `B2_*` lines in `.env`.
2. Restart `npm run dev`.

Generated images persist under `.tmp/generated` and are served at `/generated/<file>`.

Use this when DNS is not ready yet or you are offline with `OPENROUTER_MOCK=1`.

## Verify the setup

Run these after DNS propagates (often minutes; up to 24h in rare cases).

### 1. DNS resolves

```sh
dig +short cdn.galx.ai
```

You should see Cloudflare anycast addresses (when proxied), not `NXDOMAIN`.

### 2. Friendly URL baseline (optional)

Upload a test object or complete one forge pull, then copy the stored `imageUrl` from the batch/registry. Or probe a known key:

```sh
curl -sI "https://f005.backblazeb2.com/file/printeregg/avatars/<uid>/<file>.png"
```

Expect `HTTP/2 200` and `content-type: image/png`.

### 3. CDN hostname

```sh
curl -sI "https://cdn.galx.ai/file/printeregg/avatars/<uid>/<file>.png"
```

Expect `200`. If step 2 works but step 3 fails, fix DNS/CNAME/Cloudflare proxy — not the app.

### 4. End-to-end in the app

1. Sign in → **Forge** → open a pack.
2. Wait for the reveal to finish.
3. Open **My avatars** — the portrait should load from `https://cdn.galx.ai/file/...`.
4. Hard-refresh; image should still load (immutable cache headers).

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| `Could not resolve host: cdn.galx.ai` | No DNS record or not propagated | Add CNAME in [DNS setup](#dns-setup--cloudflare--custom-domain-recommended); wait for propagation |
| Batch **completed** but image blank | CDN 404 or blocked read | Confirm bucket/objects are public; test Friendly URL with `curl -sI` |
| CDN 404, Friendly URL 200 | Wrong CNAME target or path rewrite | CNAME → `fXXX.backblazeb2.com` (Friendly URL), not S3 endpoint; avoid path-stripping Page Rules |
| CDN 404, Friendly URL 404 | Object missing or wrong key | Check B2 bucket for `avatars/<uid>/…`; confirm upload succeeded (no `b2_upload_failed_*` in batch error) |
| `b2_config_missing:…` in API errors | Partial `B2_*` in `.env` | Set **all** of `B2_ENDPOINT`, `B2_REGION`, `B2_BUCKET`, `B2_KEY_ID`, `B2_APP_KEY`, `B2_PUBLIC_URL` |
| Works in prod, blank on localhost | `.env` has `B2_*` but CDN not reachable locally | Comment out `B2_*` for local `/generated/` URLs, or fix DNS |
| Old URLs missing `/file/<bucket>/` | Pre-migration stored URLs | Restart app once — registry/batch stores run a one-time URL upgrade on load; re-pull if needed |

## Persisted URL migration

Older builds stored URLs as `https://cdn.galx.ai/avatars/…` (without `/file/<bucket>/`). On startup, file- and Firestore-backed registry/batch stores upgrade those entries to the modern shape. New generations always write the correct URL.

## Reveal pipeline (client)

Generation status reaches the browser through a **dual-transport** stack in `src/lib/batches/client/`:

| Layer | Role |
|-------|------|
| **SSE multiplexer** | One shared `EventSource` for all topics (`batch:*`, `gacha:activity`, …) |
| **Subscription store** | `useSyncExternalStore` per `batchId` — deduped SSE + adaptive REST poll |
| **Cross-tab sync** | `BroadcastChannel` pushes terminal snapshots; other tabs apply instantly |
| **Preload policy** | `<link rel="preload">` + decode cache only for `/avatars/` or `/generated/` URLs |
| **Pack reveal** | `usePackReveal` phase machine: sealed → countdown → finalizing → revealed |

Server pages hydrate initial state via `batchDetailToGenerationState()` so progress and wait time render on first paint without waiting for SSE.

Verify the client contract: `npm run verify:client`

## Related

- [Production deployment](production.md)
- [Development guide](development.md)
- [Batches API](batches.md) — generation pipeline and `B2_*` reference
- `.env.example` — variable list
