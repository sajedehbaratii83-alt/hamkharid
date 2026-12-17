# Security notes — Phase 5 (orders & payments)

Engineering checklist, **not** a security audit, and **not legal advice**. Handling customers' money has legal and regulatory implications; get a professional review before launch.

| Risk | Control |
|---|---|
| Paying less than owed (price/total tampering) | The client sends only ids, quantity and address. Unit price comes from stored tiers/offers, totals from `computeOrderAmounts` (integers), and DB `CHECK`s enforce `subtotal = unit × qty` and `total = subtotal + shipping` |
| Faking a payment (forged webhook / redirect) | HMAC-SHA256 over the **raw body** (constant-time compare), strict body schema, **server-to-server verification** with the provider, reference/amount/currency match. A redirect never marks anything paid |
| Replayed webhooks / double processing | `UNIQUE (provider, event_id)`; a `verified` payment is never processed again; decision re-made under row locks; parallel-webhook integration test |
| Double charge for one order | Partial unique index: one `verified` payment per order; extra successful payments are refunded (`duplicate_payment`) |
| Money arriving after expiry/closure | Detected (`late_payment`) → full refund queued; the order is **not** resurrected |
| Lost refunds / refund twice | Refunds are rows (outbox) sent idempotently by refund id; `UNIQUE (payment_id, reason)`; amount ≤ paid (domain + provider check); retries with a cap |
| Overselling a group | Row lock on the group + capacity counting of paid and unexpired unpaid orders; parallel-order test |
| Duplicate orders (double click/refresh) | Idempotency key per checkout form; one live order per buyer per group/offer (partial unique indexes) |
| Cross-user access (IDOR/BOLA) | Buyer queries scoped by `buyer_user_id`, seller queries by `seller_profile_id` **in SQL**; foreign ids behave like "not found" |
| Leaking buyers' personal data | Address shown to a seller only for **paid** orders (and after a group closes); sellers never see unpaid/abandoned orders; address is stored per order, not in profiles |
| Race between cancel / pay / ship | Every transition locks the order row and uses `WHERE status = expected`; illegal transitions throw in code |
| Test money in production | `PAYMENT_PROVIDER=test` makes the app **refuse to start** in production, is blocked in preview unless explicitly allowed, `getPaymentsStatus` disables it again, and `/dev/pay/*` returns 404 |
| Card data | Never received or stored (the gateway handles it) |
| Webhook abuse | Body size cap, signature checked first, generic status codes, no details in responses |
| Secrets in logs | Only error types are logged; no webhook bodies, addresses, phone numbers or tokens |

## Residual risks
1. **No real gateway adapter.** A real one must implement `PaymentProvider` (server-side verify, idempotent refund) and its own signature scheme; gateways differ (some cannot refund programmatically).
2. **No seller payout / commission / escrow**: you must decide how and when sellers are paid and how funds are held (legal implications).
3. **Policy is a placeholder** until you approve it (Q1, Q2, Q9, Q10, …).
4. Order refunds depend on the daily job if the immediate attempt fails.
5. The shipping address is plain text in the database (no field-level encryption yet).
6. The SQL (`orders/queries.ts`, `payment-flow.ts`, migration 0005) is covered by `orders/queries.pg.test.ts`, which **must be run** against PostgreSQL.
