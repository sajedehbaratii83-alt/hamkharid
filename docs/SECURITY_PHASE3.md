# Security notes — Phase 3 (public marketplace)

Engineering checklist, **not** a security audit.

| Risk | Control |
|---|---|
| SQL injection via search/filter | Every value is a bound parameter; sort is chosen from a whitelist of fixed SQL fragments; category/slug validated by regex; page clamped |
| LIKE-wildcard abuse (`%`, `_`) | User text is escaped; tests prove `%` and `_` do not match everything |
| Search DoS / scraping | Query ≤ 80 chars, ≤ 4 tokens ≤ 40 chars, page ≤ 200, 60 text searches/min/IP, trigram index, `LIMIT` always applied |
| IDOR on interest | The action never accepts a user id: it uses the session user. Updates are scoped by `(group_purchase_id, user_id)`; a confirmed row cannot be changed by this action (SQL `WHERE`, tested) |
| Mass assignment | The action reads only `groupBuyId` (UUID) and `quantity` (1–5 digits) and re-validates limits server-side from the database |
| Price/total tampering | The client total is display-only; nothing monetary is stored or trusted in this phase |
| Seller joining own listing / inactive group | `checkInterest` blocks own listing, not-started, ended, full, and out-of-range quantities (unit-tested) |
| Write abuse | 20 interest actions/min/user |
| Hidden content leak | Drafts, unverified sellers, removed products and (in production) demo rows are never returned; unknown/malformed ids all give the same 404 |
| Stored XSS | All seller text is rendered through React (escaped); no `dangerouslySetInnerHTML`; `whitespace-pre-line` only |
| Malicious image URLs | DB `CHECK` requires `https://`; mapper drops anything else; images use `referrerPolicy="no-referrer"` and `alt` is required |
| Fake discounts / activity | Discount % only if the seller's reference price is really higher; progress uses confirmed quantity only; demo data is labelled and hidden in production |
| Cron abuse | `/api/cron/group-buys` requires `Bearer CRON_SECRET` (constant-time), idempotent |

## Residual risks
1. **Seller-hosted images** can act as tracking pixels. Phase 6 should proxy/upload to Vercel Blob and a strict CSP (Phase 7) should restrict `img-src`.
2. Per-IP search limits can affect users behind shared NAT; no CAPTCHA/bot detection yet.
3. Seller-provided text is not moderated automatically (report table exists; review UI is later).
4. The SQL in `queries.ts` and migration `0003` is covered by `queries.pg.test.ts`, which **must be run** against PostgreSQL (CI job `integration`, or `TEST_DATABASE_URL` locally).
