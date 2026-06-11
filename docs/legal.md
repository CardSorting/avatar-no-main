# Legal and policy pages

Galx ships draft in-app legal pages at `/legal/*`. Copy is for product transparency and **has not been reviewed by legal counsel**.

## Routes

| Page | Route | LiveView action |
|------|-------|-----------------|
| Terms of service | `/legal/terms` | `:terms` |
| Privacy policy | `/legal/privacy` | `:privacy` |
| Marketplace rules | `/legal/marketplace` | `:marketplace` |

Implementation: `AvatarBackendWeb.LegalLive` + `AvatarBackendWeb.LegalComponents`.

## Where links appear

| Location | Links |
|----------|-------|
| Landing footer | Terms · Privacy · Marketplace rules |
| Marketplace FAQ footer (`footer_help`) | All three |
| Marketplace subpage footer | Marketplace rules · Privacy |
| Sign-in page | Terms · Privacy |

## Policy scope (summary)

### Terms of service

- Virtual credits are not real currency and are non-refundable except as described in product rules
- Generated avatars and gacha pulls are licensed for use within the platform context
- Account termination and data retention summary

### Privacy policy

- Firebase Authentication (email/identity provider data handled by Google)
- What is stored: registry ownership, watchlists, ledger, auction history, saved listings
- Image generation prompts sent to OpenRouter
- Optional B2/CDN URLs for generated images
- No sale of personal data; contact maintainers for deletion requests

### Marketplace rules

- Auction format (English auction, credit bids)
- Seller cancel policy (before first bid only)
- Outbid refund behavior
- Prohibited content (no illegal, harassing, or infringing listings)
- Dispute process (manual / best-effort — no automated arbitration in v1)

## Updating copy

1. Edit sections in `backend/lib/avatar_backend_web/components/legal_components.ex`.
2. Keep the policy notice visible until counsel review.
3. Add or extend tests in `backend/test/legal_live_test.exs`.
4. Update this file if routes or scope change.

## Third-party services

| Service | Purpose | Policy link |
|---------|---------|-------------|
| Firebase Auth | Sign-in | [Google Firebase Terms](https://firebase.google.com/terms) |
| OpenRouter | Image generation | [OpenRouter](https://openrouter.ai/) |
| Backblaze B2 (optional) | Image CDN | [Backblaze Terms](https://www.backblaze.com/company/terms.html) |

## Related

- [Roadmap](roadmap.md)
- [Security](security.md)
- [Marketplace](marketplace.md)
