# Cloudflare DNS — galx.ai → Azure Container Apps

This guide configures **Cloudflare DNS** to serve `galx.ai` (and optionally `www.galx.ai`) from your **Azure Container Apps** instance. It does **not** cover the Backblaze B2 image CDN (`cdn.galx.ai`) — see [cdn-dns.md](cdn-dns.md) for that.

## Architecture

```text
Browser ──► https://galx.ai
                  │
           Cloudflare (proxy / orange cloud)
                  │
                  ▼ (CNAME)
    galx-web.<region>.azurecontainerapps.io
                  │
                  ▼
         Azure Container Apps
        (Next.js + PostgreSQL)
```

Cloudflare terminates TLS and forwards requests to the Azure Container Apps default hostname. Azure sees traffic arriving from Cloudflare's IP range.

## Prerequisites

- **galx.ai** is already registered and its nameservers point to Cloudflare
- Azure Container App is deployed and responding at its default URL, e.g.:
  ```
  https://galx-web.xyz12345.eastus.azurecontainerapps.io
  ```
  Verify with:
  ```sh
  curl -sI https://galx-web.xyz12345.eastus.azurecontainerapps.io/health
  # Expect: 200 OK
  ```
- You have a Google OAuth client ID/secret configured for `https://galx.ai` (and `http://localhost:3000` for dev) in the Google Cloud Console

## Step 1 — Azure Container App custom domain

Before Cloudflare can route traffic, Azure needs to know about the custom domain.

**Option A — Using the Azure Portal:**
1. Go to your Container App → **Custom domains**
2. Add `galx.ai` as a custom domain
3. Azure provides a verification TXT record (e.g. `asuid.galx.ai` → a unique hash)
4. Copy this record — you'll add it to Cloudflare DNS in the next step

**Option B — Using the Azure CLI:**
```sh
az containerapp hostname add \
  --name galx-web \
  --resource-group rg-galx-prod \
  --hostname galx.ai

az containerapp hostname list \
  --name galx-web \
  --resource-group rg-galx-prod \
  --query "[].{hostname:name, verification:properties.verificationText}" \
  -o tsv
```

Take note of the **verification TXT value** from the output.

## Step 2 — Cloudflare DNS records

In the **Cloudflare dashboard** for `galx.ai`:

### A. Verification TXT record (required by Azure)

| Type | Name | Value | Proxy |
|------|------|-------|-------|
| `TXT` | `asuid` | `<verification-hash-from-azure>` | DNS only (grey cloud) |

This proves to Azure you control the domain. It can be removed after the custom domain is verified.

### B. Apex domain record

| Type | Name | Target | Proxy |
|------|------|-------|-------|
| `CNAME` | `@` | `galx-web.xyz12345.eastus.azurecontainerapps.io` | Proxied (orange cloud) |

- **Name `@`** is the apex (`galx.ai` itself).
- **Proxied (orange cloud)** enables Cloudflare's CDN, DDoS protection, and TLS termination.
- If Cloudflare CNAME flattening is enabled (default for most plans), CNAME at apex works fine.

### C. www subdomain (optional)

| Type | Name | Target | Proxy |
|------|------|-------|-------|
| `CNAME` | `www` | `galx.ai` | Proxied (orange cloud) |

This redirects `www.galx.ai` to the apex. Add a page rule or redirect rule to 301 `www` → `https://galx.ai`.

### Example DNS table

```
galx.ai        CNAME  →  galx-web.xyz12345.eastus.azurecontainerapps.io  (proxied)
www.galx.ai    CNAME  →  galx.ai                                          (proxied)
asuid.galx.ai  TXT    →  <azure-verification-hash>                        (DNS only)
```

## Step 3 — TLS/SSL

### Cloudflare side

1. In **Cloudflare → SSL/TLS → Overview**, set mode to **Full (strict)**.
2. In **Cloudflare → SSL/TLS → Origin Server**, create an **Origin Certificate** for `galx.ai` and `*.galx.ai` (or let Azure handle it).
3. Upload the origin certificate and private key to your Container App (see Azure steps below).

### Azure side

In your Container App → **Custom domains**:

1. Select `galx.ai`
2. Cloudflare requires an **origin certificate** so Azure can present a valid cert to Cloudflare's origin pull requests.
3. In Cloudflare → SSL/TLS → Origin Server → **Create Certificate**:
   - Private key type: ECC or RSA (RSA 2048 is safest)
   - Hostnames: `galx.ai`, `*.galx.ai`
   - Validity: 15 years
4. Copy the **Origin Certificate** (PEM) and **Private Key** (PEM).
5. In Azure Container App → Custom domains → Add binding:
   - Certificate type: Upload
   - Upload the PEM certificate blob and paste the private key
6. Azure validates and activates the binding. Status should show **Active**.

### SSL/TLS recommendation

| Setting | Value | Reason |
|---------|-------|--------|
| SSL/TLS mode | **Full (strict)** | Requires valid origin cert; most secure |
| Always Use HTTPS | **On** | Redirect HTTP → HTTPS |
| Minimum TLS Version | **1.2** | Broad compatibility + security |
| Opportunistic Encryption | **On** | Harmless optimization |

## Step 4 — Auth.js / NextAuth callbacks

Update your `.env` / Azure Container App environment variables so Google OAuth accepts the new domain:

```env
NEXTAUTH_URL=https://galx.ai
AUTH_SECRET=<your-auth-secret>
GOOGLE_CLIENT_ID=<your-google-client-id>
GOOGLE_CLIENT_SECRET=<your-google-client-secret>
```

In the **Google Cloud Console → APIs & Services → Credentials**, add or update the OAuth 2.0 redirect URI:

```
https://galx.ai/api/auth/callback/google
```

Also add `http://localhost:3000/api/auth/callback/google` for local dev.

## Step 5 — Verify

### DNS resolution

```sh
dig +short galx.ai
# Expect: Cloudflare anycast IPs (e.g. 104.16.x.x, 172.64.x.x)

dig +short www.galx.ai
# Same set of Cloudflare IPs (if proxied)
```

### Health endpoint

```sh
curl -sI https://galx.ai/health
# Expect: 200 OK

curl -s https://galx.ai/health
# Expect JSON: { "status": "ok", "authMode": "authjs_session", ... }
```

### Auth flow

```sh
# Visit in browser:
open https://galx.ai/login
# Sign in with Google → should redirect back to /forge
```

### www redirect (if configured)

```sh
curl -sI https://www.galx.ai/health
# Expect: 301 → https://galx.ai/health
```

## Step 6 — Remove verification TXT

Once the custom domain is **Active** in Azure Container Apps, you can delete the `asuid.galx.ai` TXT record from Cloudflare DNS. It served its purpose.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| `ERR_SSL_VERSION_OR_CIPHER_MISMATCH` | SSL mode is Full (strict) but no origin cert uploaded to Azure | Upload Cloudflare origin certificate to Container App custom domain binding |
| `522 Connection timed out` | Azure Container App not responding or custom domain not bound | Confirm Container App is running and `galx.ai` is added to custom domains |
| `404 Not Found` / default Azure welcome page | Custom domain not wired to the app | Check Container App ingress config; ensure `galx.ai` is in the hostname list |
| Auth.js "redirect_uri_mismatch" | `NEXTAUTH_URL` doesn't match the domain or Google Cloud Console missing redirect URI | Set `NEXTAUTH_URL=https://galx.ai` and add the callback in Google Console |
| `ERR_TOO_MANY_REDIRECTS` | SSL/TLS loop (e.g. Cloudflare Flexible + app redirect to HTTPS) | Set Cloudflare SSL to **Full (strict)** and disable app-level HTTPS redirect |
| Google sign-in works but session drops on refresh | `AUTH_SECRET` not consistent across container restarts | Set `AUTH_SECRET` as a fixed value (not auto-generated) in env vars |
| Image generation succeeds but avatars show blank | `B2_PUBLIC_URL` or image CDN DNS not configured separately | See [cdn-dns.md](cdn-dns.md) for the `cdn.galx.ai` setup |

## Related

- [Production deployment](production.md) — full deploy checklist
- [cdn-dns.md](cdn-dns.md) — Backblaze B2 image CDN DNS (`cdn.galx.ai`)
- `.env.example` — all environment variables
- [Azure Container Apps custom domains docs](https://learn.microsoft.com/en-us/azure/container-apps/custom-domains-certificates)
- [Cloudflare — Full (strict) SSL](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/)
