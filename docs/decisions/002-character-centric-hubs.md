# ADR 002: Character-centric marketplace hubs

**Status:** Accepted  
**Date:** 2026-06-10

## Context

Avatar marketplaces can organize inventory by **seller profile** (eBay stores) or by **collection / set** (OpenSea collection pages). Galx characters already exist as first-class catalog entities with shared variation pools and sealed booster cases.

Users collect specific `inst_*` instances but identify strongly with **base character** identity (Cipher Nine, Neon Runner, …).

## Decision

All auction listings live under **centralized character hub** pages:

- URL: `/marketplace/characters/:character_id`
- API: `/api/marketplace/characters/:character_id/auctions`
- Firestore: `marketplace_characters/{characterId}/auctions/{auctionId}`

There are **no per-user storefront URLs**. Seller identity appears on listing cards and detail, but browse/discovery is collection-first.

## Consequences

**Positive**

- Matches OpenSea-style collection browse users already understand
- Floor price and “N for sale” stats are meaningful per character
- Cross-sell on collection pages (related listings, sold history) is natural
- Catalog additions automatically get a marketplace hub

**Tradeoffs**

- Sellers cannot brand a personal shop page
- API clients must know `character_id` for listing operations (derived from collectible metadata)
- Search/filter UX focuses on character name and category, not seller name

## UX principles derived from this decision

Documented in [Marketplace — Design principles](../marketplace.md#design-principles):

- Collections first
- Guest browse by character and listing detail without sign-in
- “My activity” is a separate signed-in destination (eBay “my bids” pattern), not a public profile

## Related

- [Domain model](../architecture/domain-model.md)
- [Marketplace](../marketplace.md)
- [Marketplace API](../marketplace-api.md)
