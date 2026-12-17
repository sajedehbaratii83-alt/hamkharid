# PROJECT_SPEC — همخرید (HamKharid)

> **Status:** Phase 0 (Discovery & Specification) — **awaiting owner approval**.
> No application code exists yet. Items marked **[DECISION NEEDED]** are business rules the owner must decide; nothing here silently invents them.

---

## 1. Product understanding

HamKharid is a Persian-first (RTL, Jalali calendar, Persian digits, toman) marketplace combining:

1. **Group buying** — buyers join a shared purchase of a listed product; as confirmed quantity grows, the price tier improves.
2. **Buyer requests (RFQ)** — a buyer asks for a product that is not listed; sellers submit structured offers; the buyer compares and selects one; others can join the same request ("تجمیع تقاضا").

Audiences: **buyers** and **sellers**. Revenue hypothesis: commission on completed orders (subscriptions later, not implemented without approval).

The differentiation (group buying + buyer-led demand + seller competition) is a **hypothesis to validate**, not a proven claim. The UI and copy must never claim uniqueness or traction.

---

## 2. Roles and permissions

One **User** account (phone number) can hold several roles. The reference UI's "من خریدارم / من فروشنده‌ام" switch on the requests page implies a single account can act as buyer or seller.

| Role | How obtained | Can do |
|---|---|---|
| Guest | none | Browse home, listings, details, storefronts, help pages; search |
| Buyer | OTP login | Create/edit/cancel own requests; join group buys; compare/select offers; place and track own orders; cancel/refund where policy allows; manage profile and addresses |
| Seller (unverified) | Buyer + seller onboarding | Prepare store profile; cannot publish listings/offers until approved **[DECISION NEEDED #3]** |
| Seller (verified) | Admin verification | Create group-buy listings; browse relevant requests; submit/edit/withdraw offers; manage own orders and fulfillment |
| Moderator / Support | Assigned by admin | Review reports, hide listings/requests, handle disputes (no financial powers) |
| Admin | Assigned by super admin | Verify sellers, manage categories, moderation, disputes |
| Super admin | Seeded | Role assignment, financial overrides (always audit-logged) |

**Object-level rules (BOLA/IDOR):** every query for private data is scoped by the authenticated user id server-side. A seller can only touch rows whose `seller_id` is theirs; a buyer only rows whose `buyer_id` is theirs. UI hiding is never the control.

---

## 3. MVP scope vs. later

**In MVP (Phases 1–7)**
- Public: home, group-buy listing + detail, requests listing + detail, seller storefront, help/FAQ, legal pages, contact.
- Auth: phone OTP (mock SMS in dev only).
- Buyer: create request, compare/select offers, join group buy, orders, basic dashboard.
- Seller: onboarding, create group-buy listings, submit offers, manage orders.
- Payment: **abstraction + test adapter only**. No real money until gateway chosen **[DECISION NEEDED #5]**.
- PWA, accessibility, security hardening, Vercel deployment.

**Later (not in MVP unless approved)**
- Real SMS provider and real payment gateway (need owner accounts).
- Reviews/ratings system (see §7 — design shows ratings; we show them only when real data exists).
- Seller subscriptions, advanced analytics, chat/messaging, in-app wallet, multi-language, native apps.
- Full admin UI **[DECISION NEEDED #4]** (data model + access control are built regardless).

---

## 4. Page inventory and reference mapping

| # | Page | Reference image | Notes |
|---|---|---|---|
| 1 | Home | `01-home.png` | Hero + flow diagram, search + categories, "in-progress group buys" carousel, "can't find product" CTA, how it works, seller CTA banner, footer |
| 2 | Group-buys listing | `02-group-buys-listing-mobile.png` | Mobile reference only → desktop layout extends the same card system |
| 3 | Group-buy detail | `03-group-buy-detail.png` | Gallery, specs, price + discount, progress, quantity stepper, payable total, seller card, tabs, similar products |
| 4 | Create request | `04-create-request.png` | Sectioned form with live preview card |
| 5 | Requests listing | `05-requests-listing.png` | Buyer/seller toggle, search, filters, status chips, progress, pagination |
| 6 | Request detail + offers | `06-request-detail-offers.png` | Progress ring, offer cards, comparison table, tier pricing table, selected-seller panel, sticky confirm bar |
| 7 | Seller storefront | `07-seller-storefront.png` | Stats, about/brands, tabs (products / group buys), policies, reviews, trust badges, contact |
| 8 | Auth + OTP | **none** | Extend design system (centered card, large OTP boxes) |
| 9 | Buyer dashboard | **none** | Extend |
| 10 | Seller onboarding + dashboard | **none** | Extend |
| 11 | Checkout / order / payment result | **none** | Extend |
| 12 | Help/FAQ, legal, contact | **none** | Extend |
| 13 | 404, loading, empty, error, success | **none** | Extend |
| 14 | Admin | **none** | Scope pending **[DECISION NEEDED #4]** |

**Principle:** pages without a reference reuse the same tokens/components (§5); no new visual style is invented.

---

## 5. UI reference analysis and design system

### 5.1 Observed (from the 7 images)
- **Brand:** "همخرید" wordmark in dark green with a green/orange shopping-bag icon.
- **Style:** soft, friendly, light. Cream page background, white cards with large radii and very soft shadows, decorative pale-green blobs and leaf illustrations behind hero sections, 3D-style illustrations (laptop, megaphone, clipboard, storefront).
- **Colors (approximate, sampled from images — to be finalized in Phase 1):**

| Token | Approx. value | Use |
|---|---|---|
| `--green-900` | `#0F493C` | Banners, footer-adjacent dark surfaces |
| `--green-700` | `#0A5B42` | Primary buttons, headings, icons, selected states |
| `--green-100` | `#ECFCEE` | Positive/progress tinted surfaces |
| `--orange-500` | `#F67626` | Secondary CTA (ثبت‌نام, مشاهده خرید, پیوستن), prices on cards, urgency chips |
| `--orange-50` | `#FBF4EF` | Neutral/"waiting" tinted surfaces |
| `--cream-50` | `#FEFBF6` | Page background |
| `--blue-100` | light blue | "New" status chip |
| `--gray-*` | neutral | Borders, struck-through old price, disabled |

- **Typography:** bold Persian sans headings, regular body. Plan: **Vazirmatn** (open source), self-hosted, weights 400/500/700/800.
- **Shape/spacing:** radius ≈ 12–16 px on cards, pill (fully rounded) chips and buttons, ≈ 8-pt spacing grid, generous padding.
- **Components identified:** top nav (logo, links, dropdown, bell, login outline button, signup orange button), search bar with category select, category pills, product card (image, title, price, progress, shipping, countdown, CTA), status chips (در حال دریافت پیشنهاد / در انتظار پیشنهاد / جدید / تکمیل شد / N ساعت باقی‌مانده), progress bars and ring, quantity stepper, tabs, segmented toggle, filter bar chips, pagination, comparison table, tier-price table, form sections with icon headers, live-preview card, sticky bottom action bar, trust badges, review cards, footer with trust seal.
- **Icons:** outlined, rounded, green (Lucide-style set suffices).

### 5.2 Ambiguities and inconsistencies found in the references (must be resolved, not copied)
1. **Mock numbers don't add up** (e.g. image 6: offer "الف" 30 × ۱,۴۵۰,۰۰۰ + ۱۲۰,۰۰۰ shipping ≠ ۴۵,۰۰۰,۰۰۰). Totals will be **server-calculated**; the layout is kept, numbers are not.
2. **Header mismatch** on the same page (image 6: "۲۰ عدد" demand vs "۲۴ از ۳۰"). Real data will be consistent.
3. **Fake-looking trust data**: ratings (۴.۷ / ۲۵۰ نظر), "۱۲۵۰ نظر", "+۱۰ هزار سفارش", "تا ۴۰٪ تخفیف", "فروشنده برتر", badges. The product rules forbid fabricated ratings/discounts/activity. **Plan:** keep every component and its position, but render it only when backed by real data (or hide/empty-state it). See **[DECISION NEEDED #8]**.
4. **Struck-through "old price" + "% کمتر" chips**: shown only when the seller supplies a verifiable reference price; otherwise hidden.
5. **Units**: group listings use "نفر" (people) while requests use "عدد" (units). **[DECISION NEEDED #7]**.
6. **Logo styling differs** between images 1/3 (clean wordmark) and 2 (brush-style wordmark). We'll use the clean wordmark from the desktop images unless the owner says otherwise.
7. **Latin comma** in some mock prices (`۲,۴۹۰,۰۰۰`); we'll use the Persian thousands separator `٬`.
8. Image 2 is **mobile-only**; images 1, 3 are desktop; images 4–7 are mobile-width tall layouts. Missing breakpoints are inferred from the same grid.
9. Image 1 "how it works" row has overlapping text in the mockup; will be rebuilt cleanly.

---

## 6. Proposed architecture (Vercel-compatible)

I am choosing the stack (per the brief) based on: Vercel serverless runtime, RTL/i18n needs, beginner maintainability, and security.

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | First-class Vercel support; server components cut client JS; server actions/route handlers keep logic server-side |
| Styling | **Tailwind CSS** with logical properties (`ms-`, `pe-`, `start`, `end`) | RTL-safe by default; tokens map directly to §5 |
| UI primitives | **Radix UI / shadcn-style components** (accessible, copied into repo) | Keyboard/ARIA correctness for dialogs, selects, tabs |
| i18n | **next-intl**, Persian only at first (`fa`) | No hard-coded strings; extensible |
| Persian numerals / Jalali | **Intl** (`fa-IR`) + **date-fns-jalali**; own `normalizeDigits()` utility | Reliable conversion; store UTC |
| Database | **PostgreSQL (Neon, via Vercel Marketplace)** | Real relational DB, transactions, constraints, serverless-friendly pooling |
| ORM / migrations | **Drizzle ORM + drizzle-kit** | Typed, SQL-close, light cold starts, versioned migrations |
| Auth | **Custom phone-OTP + server-side sessions in DB** (random token, hashed at rest, httpOnly+Secure+SameSite cookie) | Auth libraries are weak for OTP-only; custom keeps full control and is auditable |
| Validation | **Zod** on every server entry point | One schema shared client/server |
| Rate limiting | **Upstash Redis (Marketplace)** behind an interface; per phone, per IP, per action | Fast atomic counters on serverless |
| File storage | **Vercel Blob** (private by default; signed/validated uploads) | No ephemeral disk dependency |
| Jobs / schedules | **Vercel Cron → protected route handlers**, idempotent (expire groups, expire offers/requests, release holds) | No always-on server. Cron frequency limits depend on the Vercel plan → verify before Phase 5 |
| SMS | `SmsProvider` interface + **MockSmsProvider** (dev only, hard-blocked in production) | Vendor-agnostic |
| Payments | `PaymentProvider` interface + **TestPaymentProvider** (dev/preview only) | No fake production payments |
| PWA | Web manifest + small hand-written/Serwist service worker (static assets only) | Never caches private data |
| Testing | **Vitest** (unit/integration), **Playwright** (e2e, RTL breakpoints) | |
| Quality | ESLint, `tsc --noEmit`, `npm audit`, lockfile committed, GitHub Actions CI | |

### 6.1 High-level data flow

```mermaid
flowchart LR
  B[Browser / PWA] -->|HTTPS| V[Next.js on Vercel<br/>server components, actions, route handlers]
  V --> DB[(Postgres<br/>Neon)]
  V --> RL[(Redis<br/>rate limits)]
  V --> BL[(Vercel Blob<br/>images)]
  V -->|SmsProvider| SMS[Mock in dev / real SMS later]
  V -->|PaymentProvider| PAY[Test adapter / real gateway later]
  PAY -->|signed webhook| V
  CR[Vercel Cron] -->|secret header| V
```

**Server-side only:** price/total calculation, OTP generation/verification, session issue/rotation, authorization, state transitions, payment verification, webhook handling, rate limiting, file validation. The browser only renders and sends intent.

### 6.2 Environments
- **Development:** local Postgres or Neon dev branch; mock SMS enabled; test payments.
- **Preview (per PR):** separate Neon branch/DB, mock SMS **disabled by guard unless explicitly allowed**, test payments only; never production credentials.
- **Production:** real DB, real providers only, `MOCK_SMS` impossible (startup check throws if `NODE_ENV=production` and mock flag set).
- Secrets only in Vercel env vars; nothing sensitive in `NEXT_PUBLIC_*`.
- Migrations: run explicitly (`drizzle-kit migrate`) as a controlled step per environment, not by editing tables by hand.

### 6.3 Costs / external accounts needed
Vercel (Pro likely needed for frequent cron and team use), Neon Postgres, Upstash Redis, Vercel Blob, (later) SMS provider, payment gateway, domain. Free tiers cover early development; I will not assume specific limits — verify at Phase 1/2.

---

## 7. State machines (draft)

Transitions marked ⚠ depend on **[DECISION NEEDED]** items.

**GroupPurchase:** `draft → active → threshold_reached → closed_fulfilled`; `active → expired_failed` (deadline passed, threshold not met) ⚠; `active/threshold_reached → cancelled_by_seller|cancelled_by_admin`.

**BuyerRequest:** `draft → open → receiving_offers → offer_selected → converted_to_order`; `open|receiving_offers → expired | cancelled | removed_by_moderator`.

**SellerOffer:** `submitted → selected → accepted`; `submitted → withdrawn | expired | rejected`; edits allowed only in `submitted` and before buyer selection.

**Order:** `pending_payment → paid → processing → shipped → delivered → completed`; `pending_payment → payment_failed | cancelled`; `paid|processing → cancelled → refund_pending → refunded` ⚠; `delivered → dispute_open → resolved`.

**Payment:** `initiated → pending → verified | failed`; `verified → refund_pending → refunded | refund_failed`. "Verified" is set **only** after server-to-server provider verification — never from a browser redirect.

**Participant (group join):** `interested(unconfirmed) → confirmed(paid/held) ⚠ → fulfilled | refunded | withdrawn`. The UI will clearly separate **confirmed** from **interested** counts.

---

## 8. Database entity proposal (high level)

`users` · `auth_challenges` (hashed OTP, expiry, attempts) · `sessions` · `buyer_profiles` · `seller_profiles` · `seller_verifications` · `addresses` / `delivery_regions` · `categories` · `products` · `product_media` · `group_purchases` · `group_price_tiers` · `group_participants` · `buyer_requests` · `request_attachments` · `seller_offers` · `orders` · `order_items` · `payments` · `refunds` · `shipments` · `notifications` · `reports` · `support_tickets` · `disputes` · `audit_logs` · `moderation_actions` · `idempotency_keys` · `webhook_events`.

Key relationships: `seller_profile 1—N group_purchases`; `group_purchase 1—N price_tiers`; `group_purchase 1—N participants`; `buyer_request 1—N seller_offers`; `seller_offer 0..1—1 order` (when selected); `order 1—N order_items`, `order 1—N payments`, `order 1—0..1 shipment`.

Rules at DB level: money stored as **integer toman** (no floats); unique `(group_purchase_id, user_id)`; unique idempotency keys; `CHECK` constraints on quantities/prices; FK `ON DELETE RESTRICT` for financial rows; timestamps `timestamptz` UTC; soft-delete where history matters. Full column-level schema is delivered in Phase 2.

Search: separate normalized column (ی/ي, ک/ك, digits, ZWNJ) for search only; original text preserved.

---

## 9. Key data flows (to be detailed per phase)

| # | Flow | Phase |
|---|---|---|
| 1 | Request + verify OTP | 2 |
| 2 | Create buyer request | 4 |
| 3 | Seller discovers request, submits offer | 4 |
| 4 | Buyer compares and accepts offer | 4 |
| 5 | Join group purchase | 3/5 |
| 6 | Threshold reached / failed | 5 ⚠ |
| 7 | Create order, start payment | 5 |
| 8 | Payment callback/webhook verification (idempotent) | 5 |
| 9 | Cancel order / refund | 5 ⚠ |
| 10 | Fulfillment and completion | 5 |

Each will document: actor/permissions, endpoint/action, validation, DB reads/writes, transaction boundary, state transition, notifications, failure/retry.

---

## 10. Initial threat model (STRIDE-flavoured summary)

| Threat | Example | Mitigation (planned) |
|---|---|---|
| OTP brute force / SMS pumping | Guess 6-digit code; spam OTP requests to premium numbers | Short expiry, single use, hashed OTP, attempt cap, per-phone + per-IP cooldowns, global SMS budget alarm, generic responses |
| Account enumeration | "number already registered" | Identical responses/timing for known/unknown numbers |
| Session theft / fixation | Stolen cookie | httpOnly, Secure, SameSite, rotation on login, server-side revocation, short idle timeout |
| IDOR/BOLA | Seller edits another seller's offer | Ownership check inside every query; tests per endpoint |
| Price tampering | Client sends custom total | Server recomputes from DB tiers; ignore client totals |
| Payment fraud/replay | Forged webhook, double callback | Signature verify, amount/currency/ref match, idempotency, server-to-server verification |
| Double-spend / race | Two joins exceed stock | Transactions + row locks / constraints |
| XSS / injection | Malicious request description | Output encoding, CSP, parameterized queries, Zod |
| Malicious uploads | Script as image | Type/size sniffing, re-encode images, isolated storage, non-executable serving |
| Fake listings / fraud sellers | Scam seller | Seller verification gate, report hooks, moderation, audit log |
| Secret leakage | Key in client bundle/logs | Server-only env, redaction, no OTP/session in logs, secret scanning in CI |
| Cron endpoint abuse | Public hit on `/api/cron` | Secret header check, idempotent jobs |
| Mock-in-prod | Dev OTP shown to public | Startup guard throws; CI test for prod config |

Honest note: no security audit or certification is claimed; a checklist and residual-risk list ship at Phase 7.

---

## 11. Risks and assumptions

- **Assumed (configurable, tell me if wrong):** launch in Iran, currency toman, Jalali calendar, Persian only; integer toman storage; one account may be buyer and seller; shipping cost is **set by the seller per listing/offer** (the references show it varying: رایگان / ۵۰٬۰۰۰ / ۱۲۰٬۰۰۰ / ۵۰۰٬۰۰۰ تومان); group "participants" counted by **confirmed** only.
- **Risk:** Iranian payment/SMS providers have their own onboarding (merchant account, enamad/e-trust), sanctions-related infrastructure constraints, and possible hosting/connectivity limits for end users in Iran — to be validated before launch.
- **Risk:** the e-trust seal ("نماد اعتماد الکترونیکی") in the footer must only be shown if the owner actually holds one.
- **Risk:** group-buy models carry legal/financial implications (holding funds, refunds, consumer-protection rules). A legal review of terms and payment flow is recommended; I am not providing legal advice.
- **Risk:** Vercel cron limits and Neon/Upstash free-tier limits may constrain early operation.

---

## 12. Owner decisions required (summary)

See `docs/OPEN_QUESTIONS.md`. Blocking for Phase 5 (money), not for Phase 1.

---

## 13. Phase plan and approvals

| Phase | Scope | Approval gate |
|---|---|---|
| 0 | This spec | ✅ now |
| 1 | Foundation, RTL, design system, PWA base | owner |
| 2 | DB + OTP auth + roles | owner |
| 3 | Public marketplace + group buying | owner |
| 4 | Requests + offers | owner |
| 5 | Orders + payment abstraction + fulfillment | owner (needs money decisions) |
| 6 | Dashboards + admin + notifications | owner |
| 7 | Hardening + release | owner |

At every phase end: full source, changelog, test results, run/deploy instructions, **GitHub-ready archive + commit message + tag**.

---

## 14. Environment variables (planned, placeholders only)

`DATABASE_URL`, `SESSION_SECRET`, `OTP_HASH_SECRET`, `APP_URL`, `ENABLE_MOCK_SMS` (dev only), `SMS_PROVIDER`, `SMS_API_KEY`, `PAYMENT_PROVIDER`, `PAYMENT_MERCHANT_ID`, `PAYMENT_WEBHOOK_SECRET`, `REDIS_URL`/`REDIS_TOKEN`, `BLOB_READ_WRITE_TOKEN`, `CRON_SECRET`. A real `.env.example` arrives in Phase 1.

---

## 15. Deployment (outline; exact steps per phase)

Connect GitHub repo → Vercel project → add Marketplace integrations (Neon, Upstash, Blob) → set env vars per environment → run migrations → deploy → smoke test. Rollback: redeploy previous deployment; DB rollback via forward migration + Neon point-in-time restore.

---

## Addendum (Phase 1)
Implementation deviations from §6 (i18n module, Intl for Jalali, CSP timing) are listed in `CHANGELOG.md` under *Phase 1 → Deviations*.

## Addendum (Phase 2)
Deviations from §6 (postgres.js + SQL migrations instead of Drizzle; Postgres-backed rate limiting instead of Upstash; no `SESSION_SECRET`) are listed in `CHANGELOG.md` under *Phase 2 → Deviations*. Auth parameters (OTP 120 s / 5 attempts, limits, session 7 d idle / 30 d absolute) live in `src/auth/config.ts`.

## Addendum (Phase 3)
Status `closed_fulfilled` (§7) is named `closed_successful` in code. "Join group purchase" is implemented as non-binding **interest** until the payment rules (Phase 5) are approved. See `docs/MARKETPLACE.md`.

## Addendum (Phase 4)
Requests/offers follow `docs/REQUESTS.md`. Offers are confidential (owner + offering seller only). Selecting an offer does **not** create an order (Phase 5). Seller onboarding/verification UI is Phase 6.

## Addendum (Phase 5)
Money rules are the `PaymentPolicy` configuration (see `docs/ORDERS_PAYMENTS.md`), not hard-coded. Only a sandbox provider exists; real money is impossible until a real adapter is written and the policy approved. `order_items` is folded into `orders` (one product per order).
