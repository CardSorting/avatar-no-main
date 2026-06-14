# Domain model

How Galx entities connect: gacha instances, credits, and marketplace auctions. For pull mechanics see [Gacha system](../gacha-system.md). For API shapes see [Marketplace API](../marketplace-api.md).

## Entity overview

```mermaid
erDiagram
  USER ||--o{ INSTANCE : owns
  USER ||--o{ WATCHLIST_ENTRY : saves
  USER ||--o{ CREDIT_BALANCE : has
  CHARACTER ||--o{ INSTANCE : templates
  VARIATION ||--o{ INSTANCE : styles
  CHARACTER ||--|| CHARACTER_HUB : maps_to
  CHARACTER_HUB ||--o{ AUCTION : contains
  INSTANCE ||--o| AUCTION : listed_as
  AUCTION ||--o{ BID_ESCROW : holds
  USER ||--o{ AUCTION : sells
  USER ||--o{ AUCTION : high_bids
```

| Entity | Id pattern | Storage (dev) | Storage (prod) |
|--------|------------|---------------|----------------|
| User | Firebase `sub` | — | Firebase Auth |
| Instance (collectible) | `inst_*` | `registry.json` | `GACHA_DATA_DIR` |
| Character | catalog slug | `collection/gacha/` | shipped with release |
| Character hub | same as character | marketplace store | Firestore |
| Auction | `auc_*` | marketplace store | Firestore subcollection |
| Credits | per user | ledger files | Firestore ledger |

## Instance lifecycle

```text
Pull (Forge) ──► inst_* minted in Registry (status: pending)
              ──► Batch job generates imageUrl
              ──► status: collected → appears in My avatars

Inventory states (API listingStatus):
  generating ──► pending, batch still running
  owned      ──► collected, not on auction
  listed     ──► active auction for this inst_*

Sell ──► Auction created (collectible locked as listed)
     ──► Hub stats updated (active_auctions, floor_price)

Bid ──► Credits escrowed from bidder ledger → sys:revenue
     ──► Previous high bidder refunded on outbid

Settle ──► Escrow transferred to seller (no second buyer debit)
        ──► Registry.transfer_ownership/3 → buyer owns inst_*
        ──► PubSub: collectible_acquired / collectible_sold
        ──► Or: no bids → expired listing
```

Only **collected** instances with a finished **imageUrl** appear in `sellable` lists. **Inventory** (`list_inventory/1`) includes pending instances with `listingStatus: generating`.

## Character-centric hubs

Listings are grouped under **base character** collections, not seller profiles. Every Cipher Nine auction appears on the Cipher Nine hub page regardless of who listed it.

**Decision:** [ADR 002 — character-centric hubs](../decisions/002-character-centric-hubs.md)

Implications for contributors:

- API paths always include `character_id`
- Browse UI sorts by collection, not seller
- Floor price is per character hub, not per user

## Credits and escrow

Bids spend **ledger credits**, not on-chain tokens. Credits are **escrowed when the bid is placed**, not when the auction settles.

| Action | Ledger effect |
|--------|---------------|
| Place bid | Debit bidder (`marketplace_bid`); credit held in `sys:revenue` |
| Outbid | Refund previous high bidder from escrow |
| Win at settle | Transfer escrow to seller (`marketplace_sale`); **no second buyer debit** |
| Cancel (no bids) | No credit movement |
| Expire (no bids) | No credit movement |

Production requires `require_spend_request_id: true` for spend operations.

**Decision:** [ADR 003 — credits escrow for bids](../decisions/003-credits-escrow-for-bids.md)

→ [Marketplace — Bid rules](../marketplace.md#bid-rules)

## Auction states

| Status | Meaning |
|--------|---------|
| `active` | Accepting bids until `ends_at` |
| `sold` | Settled with a winning bid |
| `cancelled` | Seller removed before first bid |
| `expired` | Ended with zero bids |

`Marketplace.Settler` (GenServer) auto-settles ended active auctions when enabled.

## Ownership transfer

On successful settlement:

1. Escrow (`sys:revenue`) credits the seller — buyer is not debited again
2. `Registry.transfer_ownership/3` updates `owner_uid` on the `collectible_id`
3. Auction marked `sold` with `buyer_uid`, `sold_at`
4. Hub `total_sold` increments; `floor_price` may update
5. `PriceHistory` records sale snapshot (if enabled)
6. PubSub notifies buyer (`collectible_acquired`) and seller (`collectible_sold`)

On cancel before first bid:

- Auction `cancelled`; collectible returns to `owned` inventory
- PubSub `listing_cancelled` to seller

**User inventory surfaces:**

| Surface | Route / API | Content |
|---------|-------------|---------|
| **My avatars** | `/forge/collection`, `Gacha.collection/1` | Bag: generating + owned + listed |
| **Purchases** | `/marketplace/my?tab=purchases`, `GET /my-purchases` | Won auctions (receipts) |
| **Sales** | `/marketplace/my?tab=sales`, `GET /my-sales` | Sold auctions (receipts) |
| **Collection API** | `GET /api/marketplace/collection` | Full inventory + summary |

Pending pulls show `listingStatus: generating` with `batchPath` until the image is ready.

Listing the same look again requires a new pull — instances are unique `inst_*` rows even when visuals match.

## Store boundaries

```text
AvatarBackend.Gacha.Registry     — who owns which inst_* (list_inventory, transfer_ownership)
AvatarBackend.Marketplace        — auctions + hub stats + inventory annotation
AvatarBackend.Credits / Ledger   — balances and journal (bid escrow, settlement)
AvatarBackend.Batches            — image generation jobs
```

LiveView and JSON controllers call **context modules** only — never Firestore directly from the web layer.

## Related

- [Gacha system](../gacha-system.md)
- [Marketplace](../marketplace.md)
- [Marketplace API](../marketplace-api.md)
- [Production](../production.md) — Firestore paths
- [LiveView realtime](liveview-realtime.md)
