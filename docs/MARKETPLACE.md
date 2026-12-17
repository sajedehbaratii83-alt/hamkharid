# Marketplace & group buying (Phase 3)

## What users can do now
- Browse **/group-buys** (search, category, sort, free-shipping filter, pagination), open **/group-buys/[id]**, see a seller's page at **/stores/[slug]**.
- Logged-in users can **register non-binding interest** in a group buy. **No payment exists yet.**
- Home page shows real featured group buys and categories (from the database).

## Key concept: confirmed vs interested
| | Meaning | Counts toward threshold? |
|---|---|---|
| **confirmed** | The buyer's order is confirmed (arrives in Phase 5 with payment) | **Yes** |
| **interested** | Non-binding interest, no money | **No** |
| **withdrawn** | Interest cancelled | No |

Progress bars, prices and statuses use **confirmed quantity only**. Interest is shown separately on the detail page.
A confirmed participation can never be downgraded by the interest action (enforced in SQL and covered by a test).

## Pricing
- A group purchase has **price tiers**: `unit price applies once confirmed quantity ≥ tier.minQuantity`.
- Rules (validated in `src/domain/group-buy.ts`): first tier starts at 1, quantities ascend, prices **strictly decrease**, tiers ≤ max total quantity.
- Money is integer toman. Totals are computed server-side/with integers; the number on the interest panel is only an **estimate** for display (nothing is charged, the server action stores only a quantity).
- The "reference price" and discount % appear **only if the seller declared a higher reference price** (no fake discounts).

## Status model
Stored: `draft → active → threshold_reached → closed_successful`, `active → expired_failed`, any open state → `cancelled`.
Displayed status is **derived** (`effectiveStatus`) from stored status + confirmed quantity + now, so pages are correct even if the stored status lags:

| Situation | Shown |
|---|---|
| active/threshold, now < starts_at | upcoming |
| open, confirmed < threshold | active |
| open, confirmed ≥ threshold | threshold_reached |
| deadline passed, confirmed ≥ threshold | closed_successful |
| deadline passed, confirmed < threshold | expired_failed |

A daily job (`/api/cron/group-buys`, Bearer `CRON_SECRET`) **persists** the final status (idempotent). It changes status only; refunds/payments are Phase 5 and depend on owner decisions (see `OPEN_QUESTIONS.md`).

## Public visibility rules
A group buy is listed only when: status is active/threshold_reached, `starts_at ≤ now < ends_at`, product `active`, seller `verified`. Detail pages are also reachable for ended/cancelled items (clearly labelled) but never for drafts or unverified sellers. Demo rows (`is_demo`) are hidden when the environment is production.

## Search
- `products.search_text` holds a **normalized** copy (Arabic/Persian letters unified, digits → Latin, ZWNJ/diacritics removed). The original text is never altered.
- Query → up to 4 tokens, all must match (AND), `ILIKE '%token%'`, **wildcards escaped**; GIN trigram index (`pg_trgm`) keeps it fast.
- Abuse brake: 60 text searches/minute/IP (Postgres counters). Query length ≤ 80, page ≤ 200, sort/category are whitelisted/validated.
- Lists are one SQL query each (LATERAL joins for confirmed counts and the first image): no N+1.

## Caching
Listing/detail/home render **per request** (`force-dynamic`) because they show live counts and depend on the URL. No stale price/count can be served. Static caching can be added later with explicit invalidation (revalidate on confirmation/cancel).

## Not in this phase (by design)
Seller UI to create listings/products (dashboard, Phase 6; the validated domain schema `groupBuyInputSchema` is ready), image upload (Blob, Phase 6; `product_media` accepts `https://` URLs only), payment and order confirmation (Phase 5), reporting UI (table `content_reports` exists), ratings/reviews (no real data → not shown).
