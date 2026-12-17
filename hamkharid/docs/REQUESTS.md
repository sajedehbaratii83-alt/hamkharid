# Buyer requests & seller offers (Phase 4)

## What exists now
| Who | Can do |
|---|---|
| Anyone | Browse **/requests** (search, category, city, sort, pagination) and open a request. See demand numbers and the **number** of offers |
| Logged-in buyer | **/requests/new** (form with live preview), edit/cancel own requests, **/account/requests**, add their own demand to someone else's request |
| Request owner | See **all offers** (cards + comparison table, sortable), **select** one, change the selection, cancel |
| Verified seller | Submit / edit / withdraw / re-submit **one offer per request**, **/account/offers**, see their own offer status on the list |

**Not implemented (by design):** seller registration + admin verification (Phase 6), payment/order from a selected offer (Phase 5), image/file attachments (needs Blob upload), notifications (Phase 6).
Until Phase 6, real sellers can only be created by an admin in the database; the dev seed provides three fictional verified sellers.

## Privacy matrix
| Data | Guest / other users | Other sellers | Offering seller | Request owner |
|---|---|---|---|---|
| Request (title, quantity, budget, city, notes) | yes | yes | yes | yes |
| Buyer identity (phone/name) | **never shown** | never | never | — |
| Number of offers | yes | yes | yes | yes |
| Offer content (price, terms, seller) | **no** | **no** | own only | all |
| Cancelled request | no | no | no | yes |
Enforced in SQL (`listOffersForOwner` joins on `buyer_user_id`, `getOwnOffer` is scoped by seller profile) and tested in `queries.pg.test.ts`.

## State machines
**Request** (stored): `open → offer_selected → converted_to_order (Phase 5)`; `open → expired` (deadline); `open|offer_selected → cancelled`; `removed` (moderation).
Displayed status is **derived**: `waiting_offers` (open, 0 live offers) / `receiving_offers` (open, ≥ 1) / `expired` by time even if the daily job has not run.
A database CHECK guarantees `selected_offer_id` is set **exactly** when the status is `offer_selected`/`converted_to_order`, and a composite foreign key guarantees the selected offer belongs to the **same** request.

**Offer:** `submitted → selected → accepted (Phase 5)`; `submitted → withdrawn`; expiry is derived (`expires_at`). Re-submitting after withdrawal or expiry updates the same row. A **selected** offer cannot be edited or withdrawn by the seller; the buyer can change their selection until an order exists.

## Rules worth knowing
- **Editing a request:** all fields while it has no live offers. Once any live offer exists, **title, category, quantity and unit are locked** (the server keeps the stored values even if the form sends others). Expiry is never changed by editing. Only open, unexpired requests are editable.
- **Selecting an offer** re-checks everything inside one transaction with the request row locked: owner, request open, offer submitted and unexpired, **the version the buyer saw** (a seller edit after the buyer loaded the page is refused with "offer changed"), and that the offer can serve the **current demand**.
- **Offer pricing:** each offer has volume tiers; the first tier starts at the seller's **minimum order quantity**, prices strictly decrease. The price shown is the tier for the request's **aggregated demand** (creator + supporters); shipping is added once. If demand is below the seller's minimum or above what they can supply, the offer is shown with a note and **cannot be selected**.
- **Aggregated demand:** other buyers can add a non-binding quantity ("تجمیع تقاضا"). It raises the demand used to evaluate offers. It is not an order and involves no payment.
- **Limits (defaults, see Q13):** requests stay visible 7/14/30 days (default 14); ≤ 20 open requests per user; 5 new requests per hour per user; 30 offers per hour per seller; supporters 20 actions/minute.
- A request or offer is **never** an order or a payment, and the UI says so.

## Decisions that need your confirmation
See `OPEN_QUESTIONS.md` Q12–Q15 (aggregated demand semantics, limits, budget visibility, seller onboarding).
