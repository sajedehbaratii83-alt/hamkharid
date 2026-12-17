# Phase 6 — Dashboards, seller onboarding, admin, notifications

## What exists now
| Area | Pages | Who |
|---|---|---|
| Buyer dashboard | `/account` (real counts, profile form, security: active sessions, logout all) | any logged-in user |
| Notifications | `/account/notifications`, bell with unread count in the header | owner only |
| Seller onboarding | `/sellers/register` (form → pending → admin decision; rejected sellers can fix and re-submit) | any logged-in user |
| Seller dashboard | `/account/seller` (real stats), `/account/seller/listings`, `/account/seller/listings/new` | verified sellers (others see their status) |
| Support | `/support` (ticket form + "my tickets" with the staff answer) | logged-in users |
| Reporting | "Report this item" button on group-buy and request pages | logged-in users |
| Admin | `/admin` (counts), `/admin/sellers`, `/admin/reports`, `/admin/tickets`, `/admin/audit` | staff, by permission |

## Staff permissions (`src/admin/permissions.ts`)
| Permission | Role needed (higher roles include lower ones) |
|---|---|
| `sellers.review` (approve / reject / suspend / reinstate) | `admin` |
| `reports.handle` (dismiss / mark handled / remove) | `moderator` |
| `tickets.handle` | `support` |
| `audit.view` | `admin` |

Give a role from your own machine (there is no web page for it, on purpose):
```bash
npm run user:role -- +989121234567 admin          # grant (the person must have logged in once)
npm run user:role -- +989121234567 admin --revoke
```
`super_admin` is never granted by the script; change it directly in the database if you ever need it.

## Seller verification (decision Q15, default used)
`unverified/rejected → pending → verified ⇄ suspended` (see `src/domain/seller-review.ts`). Only `pending → verified/rejected`, `verified → suspended`, `suspended → verified` are allowed; reject and suspend require a reason, which the seller sees. We collect only: store name, city, description, service regions, legal name, individual/company, optional license number. **No ID scans and no bank data.** Every seller power (listings, offers, fulfilment) checks `verification_status = 'verified'` in the database, so the `seller` role alone gives nothing.

Suspending a seller hides their listings and blocks new offers/fulfilment. **Orders that already exist are not touched**; a suspended seller cannot ship them, so staff must follow up through support. (Money/dispute rules are still open: Q17, Q18.)

## Seller listings
- A seller creates product + images + group buy + price tiers in one transaction; it is **published immediately** (status `active`).
- The form takes a **duration in days (1–60)** instead of calendar dates (no date picker, no Jalali conversion needed). It starts now.
- Rules enforced on the server: first tier starts at 1, prices strictly decrease as quantity rises, tiers must not exceed the maximum total, the reference price (for the discount %) must be above the best group price, max 20 active listings per seller.
- **No editing after publishing** (price changes would break the "price promise" while buyers are paying). The seller can **cancel only before any order/payment exists**; otherwise the listing runs its normal course.
- Images: up to 3 JPG/PNG/WebP, ≤ 2 MB each, ≤ 4 MB total, stored in Vercel Blob. Without `BLOB_READ_WRITE_TOKEN` the form hides the upload and listings are published without images.

## Moderation
"Remove" (reports page) sets `products.status = 'removed'` for listings/products, or `buyer_requests.status = 'removed'` for requests (only if no live order exists). This **hides the item and blocks new purchases/offers; it never moves money** and never cancels existing orders. Reports about sellers are closed without removal; use the sellers page.

## Notifications (in-app only)
Kinds: seller_submitted / verified / rejected / suspended / reinstated, offer_received / selected / unselected, order_processing / shipped / delivered / cancelled, ticket_updated, content_removed. Order and offer notifications are sent **best-effort after the real action** (a failed notification never undoes a shipment). Verification/ticket/moderation notifications are written in the same transaction as the decision. Notifications older than 180 days are deleted by the daily cron `/api/cron/cleanup`. No SMS/email/push yet.

## Not in this phase
Editing/archiving listings, category management, user management (ban/delete), refunds or dispute decisions from the admin, static pages (help, rules, refund policy: they depend on the unapproved money rules), SMS/email notifications, seller payouts.
