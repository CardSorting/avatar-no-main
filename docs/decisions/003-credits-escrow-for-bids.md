# ADR 003: Credits escrow for marketplace bids

**Status:** Accepted  
**Date:** 2026-06-10

## Context

Marketplace bids use an in-app **credits ledger**, not payment cards or cryptocurrency. Multiple users may bid on the same auction; only the high bidder's credits should be held until settlement or outbid.

## Decision

When a user places a valid bid:

1. **Debit** the bid amount from the bidder's ledger (`marketplace_bid` entry) into escrow (`sys:revenue`)
2. If displacing a previous high bidder, **credit** that user the refunded amount from escrow
3. On settlement, **transfer escrow to the seller** (`marketplace_sale`) — the buyer is **not debited again**
4. On settlement, `Registry.transfer_ownership/3` moves the `inst_*` to the buyer
5. On expire with no bids, no ledger movement occurs

Self-bids and bids below minimum are rejected in the domain layer before ledger writes.

## Consequences

**Positive**

- Users cannot bid more than their balance (`:insufficient_credits` → HTTP 402)
- Outbid users recover credits automatically
- Same ledger module serves forge rewards and marketplace

**Tradeoffs**

- Credits are not on-chain — no external audit trail beyond ledger journal
- Race conditions on concurrent bids require spend request ids in production (`require_spend_request_id: true`)
- No partial bids or payment plans

## UX implications

- Listing detail trust strip: credits held when you bid; refunded if outbid; avatar moves to My avatars on win
- My activity refreshes surface outbid / win / sold flashes via PubSub
- Winning-count badge on nav updates when you bid or are outbid
- Won avatars appear in **My avatars** and **Purchases**; sales in **Sales**
- Wallet bar links to Forge for earning more credits

## Related

- [Domain model](../architecture/domain-model.md)
- [Marketplace — Bid rules](../marketplace.md#bid-rules)
- [Security](../security.md)
