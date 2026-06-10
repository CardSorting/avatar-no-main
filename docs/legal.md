# Legal and policy pages (planned)

Galx does not yet ship in-app legal pages. Terms of service, privacy policy, and marketplace rules are on the [roadmap](roadmap.md#platform--production--planned).

## Current state

| Page | Route | Status |
|------|-------|--------|
| Terms of service | `/legal/terms` | Not implemented |
| Privacy policy | `/legal/privacy` | Not implemented |
| Marketplace rules | `/legal/marketplace` | Not implemented |

There is no footer link to legal content today. Firebase Authentication and third-party services (OpenRouter, optional B2 storage) apply their own terms.

## Planned scope

When implemented, legal pages should cover at minimum:

### Terms of service

- Virtual credits are not real currency and are non-refundable except as described in product rules
- Generated avatars and gacha pulls are licensed for use within the platform context
- Account termination and data retention summary

### Privacy policy

- Firebase Authentication (email/identity provider data handled by Google)
- What is stored: registry ownership, watchlists, ledger, auction history
- Image generation prompts sent to OpenRouter
- Optional B2/CDN URLs for generated images
- No sale of personal data; contact for deletion requests

### Marketplace rules

- Auction format (English auction, credit bids)
- Seller cancel policy (before first bid only)
- Outbid refund behavior
- Prohibited content (no illegal, harassing, or infringing listings)
- Dispute process (manual / best-effort — no automated arbitration in v1)

## Implementation notes for contributors

1. Add LiveView or static pages under `AvatarBackendWeb` at `/legal/*`.
2. Link from marketplace guest banner footer and sign-in page.
3. Keep copy in markdown or HEEx partials for easy legal review.
4. Do **not** claim legal compliance without review — mark drafts clearly.

Coordinate before starting — see [Roadmap — How to claim](roadmap.md#how-to-claim-roadmap-work).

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
