# Orders, payments, refunds & fulfillment (Phase 5)

> **Status: sandbox only.** There is no real payment gateway yet and the money rules are **not approved by the owner**.
> Everything below runs with a fake gateway ("test" provider) that **refuses to run in production**.

## How the unapproved rules are handled
Every money-related business rule is a field of the **PaymentPolicy** (`src/domain/payment-policy.ts`), read from the
`PAYMENT_POLICY_JSON` environment variable. There are **no hidden defaults**:

| Policy field | Meaning | Owner question | Implemented values |
|---|---|---|---|
| `groupBuyPaymentTiming` | When a group-buy participant pays | Q1 | `pay_on_join` only (`pay_after_threshold`, `authorize_then_capture` are **rejected** at startup — they need a decision and gateway support) |
| `groupBuyPriceRule` | Everybody pays the final (cheapest reached) tier, or the price at the time of joining | Q9 | `final_tier_for_all` (difference refunded after the deadline), `price_at_join` |
| `groupBuyFailedThreshold` | What happens when the threshold is missed | Q2 | `refund_all` only |
| `groupBuyWithdrawBeforeClose` | May a participant withdraw (full refund) while the group is open | — | `true` / `false` |
| `buyerCancelUntil` | Buyer may cancel a paid order until… | — | `before_processing`, `before_shipping` |
| `orderPaymentWindowMinutes` | Unpaid orders expire after N minutes | — | 5 … 1440 |
| `completionGraceDays` | Days between buyer's "received" and `completed` | — | 0 … 30 |

Shipping is a flat fee **per buyer order** (as in the mockups; Q10 still open).
**If the policy is missing/invalid, or no provider/secret is configured, orders and payments stay OFF** and the site behaves exactly like Phase 4
(interest only). In preview/production they additionally need `PAYMENT_POLICY_APPROVED=true`, and the test provider is forbidden in production,
so **real money is impossible until a real adapter exists and you approve the policy**.
The sample JSON in `.env.example` is a *placeholder for trying the flow*, not a recommendation. Pages show the rules that apply to a purchase **derived from the policy**,
so what the buyer reads is what the system enforces.

## What users can do (when payments are enabled)
| Who | Action |
|---|---|
| Buyer | Checkout a group buy (`/checkout/group-buy/[id]`) or the offer they selected (`/checkout/offer/[offerId]`): enter address, see the server-computed total, pay at the (fake) gateway; see orders (`/account/orders`), pay again if a payment failed, cancel (per policy), confirm delivery |
| Seller (verified) | `/account/sales`: sees **only paid orders**; the buyer's address appears **only after payment** (and for group buys after the group closes); start processing, ship with carrier + tracking code |
| System (daily job) | settle closed groups, expire unpaid orders, complete delivered orders, send queued refunds |

## Order lifecycle
```mermaid
stateDiagram-v2
  [*] --> pending_payment
  pending_payment --> awaiting_group: paid (group buy)
  pending_payment --> paid: paid (RFQ)
  pending_payment --> cancelled: buyer cancels (no money)
  pending_payment --> expired: window over
  awaiting_group --> paid: group reached threshold at deadline
  awaiting_group --> refund_pending: group failed / buyer withdraws
  paid --> processing: seller starts
  paid --> refund_pending: buyer cancels
  processing --> shipped: seller ships
  processing --> refund_pending: buyer cancels (if policy allows)
  shipped --> delivered: buyer confirms
  delivered --> completed: after grace days
  refund_pending --> refunded: refund done
```
The state machine is enforced **twice**: in code (`canTransitionOrder`, throws on an illegal move) and in SQL (`UPDATE … WHERE status = <expected>`), and every change writes an `order_events` row.

## Payment flow (why an order can't be marked paid by mistake)
1. Checkout creates the order (`pending_payment`) with amounts **computed on the server**; then a `payments` row (`initiated`) and a gateway redirect.
2. The gateway sends a **signed webhook** (HMAC-SHA256 over the raw body). Invalid signature → `401`, nothing else happens.
3. The event id is stored once (`UNIQUE (provider, event_id)`): **replays are no-ops**.
4. The server asks the provider **server-to-server** whether the payment really succeeded and for which amount/currency. A redirect or a webhook alone proves nothing.
5. Inside one transaction (order + payment rows locked) the decision is made again by `decidePaymentEvent`:
   reference/amount/currency must match; the order must still be payable; only one payment per order may become `verified` (DB unique index).
6. Money that arrives for an order that **cannot use it** (duplicate payment, late payment after expiry/closed group) is **kept on record and refunded in full** automatically.
7. The buyer returning from the gateway triggers the same verification (`reconcilePayment`) — the return page never trusts query parameters.

## Group buys
Only **paid** orders count as confirmed quantity (they are mirrored into `group_participants`). While the group is open, paid orders wait in `awaiting_group`.
At the deadline (daily job): threshold met → orders become `paid` for the seller and, under `final_tier_for_all`, the tier difference is queued as a `price_adjustment` refund;
threshold missed → every paid order is queued for a **full refund** (`group_failed`). Unpaid orders expire. Settlement is idempotent and catches up if a run fails.
Capacity (`max_total_quantity`) is enforced under a row lock; unpaid orders hold seats only during their payment window.

## Refunds
Refunds are **rows first, provider second**: created in the transaction that causes them, sent later by `processPendingRefunds` (also right after a cancellation).
Idempotent by refund id at the provider; retried up to 5 times, then marked `failed` for manual care. A payment can be refunded once per reason (`UNIQUE (payment_id, reason)`),
and the amount can never exceed what was paid.

## Not implemented (by design) — see `OPEN_QUESTIONS.md` Q16–Q20
Real gateway adapter · seller payouts/commission/escrow · disputes and returns after delivery · invoices/VAT · seller-initiated cancellation · automatic delivery when the buyer never confirms ·
`pay_after_threshold` and `authorize_then_capture` · multi-item carts (each order is one product; `order_items` is not needed yet).
