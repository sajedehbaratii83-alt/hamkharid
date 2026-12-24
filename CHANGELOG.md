# Changelog

## [CI fix] - one consistent, buildable, tested version
**Build / types**
- `QueryRunner = postgres.ISql` (src/db/client.ts): in postgres.js `Sql` and `TransactionSql` both extend `ISql`, but `TransactionSql` is NOT a `Sql`. Helpers that run inside `sql.begin()` now take `QueryRunner` (src/notifications/queries.ts, src/orders/internal.ts). This fixes all 26 TypeScript errors (admin, orders, sellers, notifications), not only the first one Vercel printed.
- `tsconfig.json` excludes a nested `hamkharid/` folder and `.gitignore` ignores it (an accidental copy of the project inside the project made `tsc` type-check an old snapshot).
- `src/app/robots.ts` no longer needs database/secret variables at build time.
- Google Fonts removed: Vazirmatn (SIL OFL) ships in `src/app/fonts/` and is loaded with `next/font/local`. Same font, same weights, build no longer needs internet.
- `package-lock.json` added (CI uses `npm ci`).

**Tests**
- `payment.test.ts`: fixtures typed with the real `decidePaymentEvent` input type (no casts).
- `vitest.config.ts`: `server-only` stub so server modules can be imported by tests (fixes `phase6.pg.test.ts`).
- `scripts/seed-demo.ts`: typed `demoSellers`; store names keep the word "فروشگاه"; demo titles/models/specs use Persian digits.
- e2e (never executed before, so several tests were out of date): OTP field and price/city fields are found by accessible name (visible labels carry a "*" marker); the click-then-read-URL race is fixed; the request flow asserts the durable states of Phase 5 ("پیشنهاد انتخاب شد" + "ادامه و پرداخت") instead of one-off form messages and accepts both wordings of "no order was created".

**Behavior**
- Detail pages (`/group-buys/[id]`, `/requests/[id]`, `/stores/[slug]`, `/dev/pay/[ref]`) now return a real **HTTP 404** for unknown ids (they returned 200 because a root-wide `loading.tsx` streamed the page first). The group-buy LIST keeps its loading skeleton through a `(list)` route group; the URL does not change. The root-wide skeleton was removed.
- Drawer navigation landmark is named "ناوبری اصلی" again (accessibility contract used by the mobile-menu test).

## [Local DB port] 
- `docker-compose.yml` now publishes Postgres on **15432** (and `setup:local` defaults to it), so copying a new zip over your folder no longer puts the old, Windows-reserved 5432 back.

## [Growth pack 1c] — menu button at the top right + housekeeping
- The menu button moved from a floating bottom button into the **header, at the top right (start side), next to the logo**. The drawer is rendered in `<body>` through a portal (the sticky header has `backdrop-filter`, which would otherwise trap a fixed child inside the header). The old hamburger menu for small screens is replaced by this one (same entries + login + day/night).
- Illustration edge fade fixed (no hard rectangle), smaller hero buttons.
- **Housekeeping:** earlier zips accidentally contained a stale nested copy of the project (`hamkharid/hamkharid/`, an old snapshot). Removed from this package. If you copied older zips over your folder, delete `hamkharid\hamkharid` inside your project folder.

## [Growth pack 1b] — quick panel is now a side menu (drawer)
- The floating button now opens a **right-side drawer** ("منو"): dimmed page behind, title + close button, grouped rows with icons and dividers (+ unread badge), and a bottom bar with login/register (or your name + logout) and the day/night switch.
- Accessibility: Escape closes, click on the dim area closes, Tab stays inside the drawer, page scroll is locked while open, focus returns to the button, motion is skipped for people who prefer reduced motion.

## [Growth pack 1] — dark mode, quick-access panel, Mashhad launch, richer demo data, sharing, analytics
### Added
- **Day / night mode**: palette moved to CSS variables (`globals.css`), `bg-white` replaced by a `surface` token, separate *text* colors so greens/oranges stay readable in dark. Choice = light / dark / follow-the-device, stored in the `theme` cookie (no flash on first paint). Toggle in the header, the mobile menu and the quick-access panel. Illustrations and demo photos are shown as clean tiles in dark mode.
- **Quick-access panel** (floating button, bottom, start side = right in RTL): one tap opens a grid of every area, adapted to who is logged in (buyer / seller / staff) with the unread badge. Navigation only; every page still checks permissions. The session endpoint now also returns two yes/no flags (`seller`, `staff`), never the roles.
- **Launch focus = all categories in Mashhad** (`src/lib/launch.ts`, one constant): default city in the request and seller forms, a note on the home page, and all demo data is in Mashhad.
- **Demo data**: 21 group buys (was 8) across all 7 categories and 3 fictional Mashhad stores, delivery 1–3 days, realistic tiers and progress; 9 requests (was 3) with competing offers. Still clearly labelled as demo.
- **Share button** on group-buy pages: system share sheet, copy message+link, or SMS (no dependency on one messenger). Demo prefix is stripped from the shared text.
- **Analytics events** (migration `0008`, `POST /api/events`): 6 allow-listed events, no IP/phone/free text, rate-limited, deleted after 180 days; counts shown in the admin overview (admin role).
- Tests: theme (4), share (5), events (4) pass here.

### Not done in this pack (needs your decisions)
Wallet / referral rewards / "group leader" bonus (money rules), buyer-created groups, auto-turning similar requests into a group buy, escrow-style payout. Photos for the 13 new products (only 8 placeholder photos exist; the rest show the category icon).

## [UI pass 1] — closer to the 7 mockups
- **Home hero** rebuilt as in the mockup: green gradient with soft blobs, headline, compact 3-step flow cards, and the laptop + cart illustration (cropped from your mockup, edges faded with a CSS mask). Seller banner now has the store illustration.
- **Page banners** (`PageHero`) with illustrations on the group-buy list, request list and new-request pages.
- **Product cards**: photo area with status and time badges on top of the image; demo label is now a small tag at the bottom of the photo instead of a separate chip.
- **Demo product photos** (`public/demo/*.jpg`) attached to demo products by `npm run db:seed:demo` (new script `attach-demo-images.ts`). Migration `0007` allows only `https://` URLs or the strict local pattern `/demo/<name>.jpg`.
- Honest limits: the photos and illustrations are **low-resolution crops of the mockups**, placeholders for the demo. Real products need real seller photos. Not yet redone: product detail, offers comparison, store and form pages (they keep the earlier simple look). Not verified in a browser here.

## [Local run] — one-command laptop setup
- `docker-compose.yml` (Postgres, local only), `npm run setup:local` (packages, `.env.local` with fresh random secrets, DB check, migrations, dev + demo seeds), `run-local.bat` / `run-local.sh`, and the Persian guide `docs/LOCAL_RUN_FA.md`.
- The generated `.env.local` was verified here against the app's own env parser and payment-policy parser. The rest (npm install, DB, dev server) could not run in this sandbox.
- Fix: `ReactNode` import in the admin layout; verified prop usage of Button/Chip/Card/fields and all `routes.*` keys used by Phase 6.

## [Phase 7.1] — Help page + SQL cross-check
- `/help` (راهنمای استفاده) is now a real page: how group buys, requests and selling work, plus an FAQ. It describes only behavior that exists and **makes no payment/refund promises** (those wait for the unapproved money rules). `/rules` and `/refund-policy` are still placeholders on purpose.
- Cross-checked every table/column/status value used by the Phase 6 SQL against migrations 0001–0005: no mismatches found (still not run on a real database).

## [Phase 7] — Hardening & launch readiness
### Added
- **Content-Security-Policy with per-request nonce** (`src/middleware.ts`, `src/lib/csp.ts`), **report-only by default** (`CSP_MODE=enforce` to block). 8 unit tests.
- Extra security headers (COOP, cross-domain policies) and `Cache-Control: private, no-store` on account/admin/checkout/support/API routes.
- `GET /api/health`, `sitemap.xml` (public verified non-demo items), `robots.txt` with sitemap and private areas disallowed.
- `docs/LAUNCH_CHECKLIST.md` (Persian) and `docs/SECURITY_PHASE7.md` (consolidated residual risks).

### Decisions / deviations
- CSP is **not enforced** by default: I cannot test it in a browser here and a wrong policy could blank the site.
- Not done (needs you or external services): real SMS provider, real payment gateway + approved money policy, legal review, static policy pages, second factor for staff, CAPTCHA.
- Still not run here: `npm install`, build, SQL on Postgres, Playwright, real uploads.

## [Phase 6] — Dashboards, seller onboarding, admin, notifications
### Added
- **Seller onboarding** `/sellers/register` (minimal data, no ID scans): `pending` → admin approve/reject (reason required) → `verified`; rejected sellers can fix and re-submit; suspend/reinstate. The `seller` role alone gives no power: every seller action checks `verified` in the database.
- **Seller dashboard** with real statistics only, **listing creation** (product + up to 3 images + group buy + price tiers in one transaction, published immediately, duration in days instead of calendar dates), listing list and **cancel before any order exists**.
- **Admin area** (`/admin`): seller review, report handling (dismiss / handled / remove), support tickets, read-only audit log. Role-based permissions checked on every page and every action; users without permission get 404.
- **In-app notifications**: bell with unread count, `/account/notifications`, 14 kinds, hooks for offers, orders, verification, tickets and moderation; 180-day retention via the daily cleanup cron.
- **Buyer dashboard** (`/account`): real counts, profile form (display name, default city), active sessions, logout-all.
- **Support** page with tickets and staff answers; **"Report this item"** on group-buy and request pages.
- **Image storage port** (`ImageStorage`) with a Vercel Blob adapter; fails closed (no upload) when `BLOB_READ_WRITE_TOKEN` is missing. Magic-byte validation, size limits, trusted-URL check.
- Migration `0006` (notifications, seller verification details, support tickets, report extras, unique indexes and CHECKs). Script `npm run user:role` to grant/revoke staff roles.
- Tests: **48 new unit tests** passing here (domain, permissions, storage, env); `sellers/phase6.pg.test.ts` (SQL against real Postgres) is **written, not run here**.
- Docs: `docs/DASHBOARDS_ADMIN.md`, `docs/SECURITY_PHASE6.md`; updates to `OPEN_QUESTIONS.md`, `SETUP.md`, `DATABASE.md`, `README.md`.

### Decisions / deviations
- You said "decide yourself", so I used the documented defaults: minimal admin, admin approval, Vercel Blob, in-app notifications only.
- Listings cannot be edited after publishing (protects the price promise); cancel only before the first order.
- "Remove" by a moderator hides content and blocks new purchases but **never moves money**.
- Help / rules / refund-policy pages are still placeholders: their text depends on the unapproved money rules (Q1, Q2, Q9, Q17, Q18).
- Not verified here (no network, no database, no browser): `npm install`, `next build`, SQL against Postgres, real image upload, Playwright. Only pure-logic unit tests were executed.

## [Phase 5] — Orders, payments, refunds & fulfillment (SANDBOX ONLY)
### Added
- **PaymentPolicy** (`PAYMENT_POLICY_JSON`): every unapproved money rule is explicit configuration with **no hidden defaults**; unimplemented options are rejected at startup. Payments are **OFF** unless provider + webhook secret + valid policy are set (and, in preview/production, `PAYMENT_POLICY_APPROVED=true`).
- **Orders:** group-buy checkout (pay on join) and RFQ checkout (from the selected offer) with address validation, server-computed totals, idempotency keys, capacity under row lock, one live order per buyer/group.
- **Payments:** provider port, sandbox `TestPaymentProvider` (fake gateway page `/dev/pay/[ref]`, 404 in production), signed webhook `/api/payments/webhook`, server-to-server verification, reconciliation on return, idempotent event processing, duplicate/late payment handling with automatic refunds.
- **Refunds** as an outbox (`refunds` table, idempotent by id, retries), buyer cancellation per policy, group settlement at the deadline (success: release + tier-difference refunds; failure: full refunds), unpaid-order expiry.
- **Fulfillment:** seller start-processing and shipping (carrier + tracking), buyer confirms delivery, auto-complete after grace days. Sellers see only **paid** orders and the buyer's address only after payment.
- Pages: `/checkout/group-buy/[id]`, `/checkout/offer/[offerId]`, `/account/orders`, `/account/orders/[id]`, `/account/sales`; links from group-buy and request pages; daily cron `/api/cron/orders`.
- Migration `0005` (orders, payments, payment_events, refunds, shipments, order_events, dev gateway tables) with `CHECK`s and unique indexes that make double charges, inconsistent amounts and repeated refunds impossible.
- Tests: **56 new unit tests (253 total, all passing here)**; `orders/queries.pg.test.ts` (SQL, races, idempotency, settlement, constraints) and `e2e/payments.spec.ts` are **written, not run here**.
- Docs: `docs/ORDERS_PAYMENTS.md`, `docs/SECURITY_PHASE5.md`; updates to `DATABASE.md`, `SETUP.md`, `OPEN_QUESTIONS.md` (Q16–Q21), `.env.example`, CI.

### Decisions / deviations
- **I did not decide the money rules.** The brief says not to invent them; they are configuration, and the sample values are **sandbox placeholders**. Real launch requires your approval and a real gateway adapter.
- `order_items` is not a separate table: every order is one product (snapshot columns on `orders`).
- RFQ orders: the buyer picks the quantity within the selected offer's range (the offer's tier at that quantity applies); aggregated demand stays informational for pricing display (Q12 still open).
- Out of scope: payouts/commission/escrow, disputes/returns, invoices/VAT, seller-initiated cancellation, auto-delivery.

### Verification status
- **Verified here:** all unit tests; **18 deliberately injected money/security bugs in the new domain code → all caught** (one initially survived and exposed a test gap that was then fixed); 772 message references; syntax of every file; TypeScript logic pass with stubs (found and fixed a type-narrowing error and an unused import); a Next.js rule violation found by review (page files must not export helpers).
- **NOT verified here (no internet, PostgreSQL or browser):** `npm install`, `next build`, ESLint, **the SQL** (migration 0005, `queries.ts`, `payment-flow.ts`), Playwright tests, real behavior of redirects/cookies, Vercel cron.

## [Phase 4] — Buyer requests & seller offers
### Added
- **Pages:** `/requests` (search, category, city, sort, pagination; sellers see their own offer status), `/requests/new` (sectioned form with live preview, per the reference), `/requests/[id]` (content depends on WHO is viewing), `/requests/[id]/edit`, `/account/requests`, `/account/offers`; header link; links on `/account`.
- **Buyer flow:** create, edit (core fields lock once live offers exist), cancel (with confirmation), see and **compare offers** (cards, sort, comparison table), **select / change selection** (no order or payment is created).
- **Seller flow:** verified sellers submit / edit / withdraw / re-submit one offer per request with **volume tiers**; selected offers are locked.
- **Aggregated demand:** other buyers add/update/withdraw non-binding quantity ("تجمیع تقاضا"); offers are priced against the combined demand.
- **Domain logic (pure, 24 + 22 tests):** request/offer status derivation, edit policy, permissions, offer evaluation (tiers, min/available range, shipping), selection checks (incl. offer **version**), supporters, offer sorting, strict form parsing with per-field error codes.
- **Database (`0004_requests_offers.sql`):** `buyer_requests`, `seller_offers`, `offer_price_tiers`, `request_supporters`; CHECKs make inconsistent selection states unrepresentable; composite FK ties the selected offer to its own request.
- **Authorization in SQL:** owner/seller-scoped queries, row locks, offers visible only to owner and offering seller (public rows carry only the NUMBER of offers).
- Daily cron `/api/cron/requests` persists expiry. Demo data extended (3 fictional sellers, supporters, competing offers).
- Tests: **59 new unit tests (197 total, all passing here)**; `src/requests/queries.pg.test.ts` (SQL, confidentiality, race, constraints) and `e2e/requests.spec.ts` (two-browser buyer/seller flow) are **written, not run here**.
- Docs: `docs/REQUESTS.md`, `docs/SECURITY_PHASE4.md`; updates to `DATABASE.md`, `SETUP.md`, `OPEN_QUESTIONS.md` (Q12–Q15).

### Bug found by the new tests and fixed
- `parseWholeNumber("1.5")` returned **15** (a dot was always stripped as a thousands separator). Separators are now accepted only as proper 3-digit grouping; "1.5", "1,5", "12,34" are rejected.

### Decisions / deviations
- Seller registration + admin verification stay in **Phase 6** (needs the admin UI). Until then real sellers are created by an admin in the database.
- No attachments/images on requests yet (needs the upload pipeline).
- `validateTiers` gained an option so offer tiers start at the seller's minimum quantity (error code renamed `first_tier_wrong_start`).
- Budget (target/max price) is public by default (as in the mockups) — see Q14.

### Verification status
- **Verified here:** 197 unit tests; 14 deliberately injected security/business bugs in the new domain code → all 14 caught; 586 message-key references checked; syntax of every file; TypeScript logic pass with stubs (found and fixed a duplicate key in `fa.ts`); no unused imports.
- **NOT verified here (no internet, no PostgreSQL, no browser):** `npm install`, `next build`, ESLint, **the SQL** (migration 0004 + `queries.ts` + seed), Playwright tests, real appearance/RTL of the new pages.

## [Phase 3] — Public marketplace & group buying
### Added
- **Pages:** live home sections (search, categories, featured group buys), `/group-buys` (search, category, sort, free-shipping filter, pagination), `/group-buys/[id]` (gallery, price tiers, confirmed progress, shipping, specs, seller, related items), `/stores/[slug]` (verified seller page). Loading/empty/error/rate-limited states.
- **Domain logic** (`src/domain/group-buy.ts`, pure + 30 tests): tier validation and lookup, progress from **confirmed** quantity only, honest discount %, integer price summary, derived status (`effectiveStatus`), state-transition table, deadline settlement, interest rules.
- **Non-binding interest** (server actions): register/update/withdraw with login redirect, per-user rate limit, audit log. Interest is **never** counted toward the threshold; a confirmed participation cannot be overwritten.
- **Database (`0003_marketplace.sql`):** products, product_media, group_purchases, group_price_tiers, group_participants, content_reports; `pg_trgm` search index.
- **Search:** normalized Persian search text, AND tokens, escaped wildcards, per-IP brake.
- **Scheduled settlement** `/api/cron/group-buys` (daily): persists `closed_successful` / `expired_failed` (status only).
- Demo data: `npm run db:seed:demo` (7 group buys incl. upcoming/ended; labelled "نمونه آزمایشی", dev-only, hidden in production).
- Browser tests (Playwright): RTL, no horizontal scroll, skip link, Persian digits, mobile + desktop, search, detail, full login → interest → withdraw flow; CI job `e2e`.
- Docs: `docs/MARKETPLACE.md`, `docs/SECURITY_PHASE3.md`; updates to `DATABASE.md`, `SETUP.md`, `OPEN_QUESTIONS.md` (Q9–Q11).
- Tests: **51 new unit tests (138 total, all passing here)**; `queries.pg.test.ts` (SQL against real Postgres) is **written but not run here**.

### Decisions
- **"Join" = non-binding interest** in this phase. Payment, order confirmation and failure/refund behavior need the owner's answers to Q1/Q2/Q9 and arrive in Phase 5. Pages state this plainly and never promise a final price.
- Status name `closed_successful` replaces the Phase 0 draft name `closed_fulfilled` (fulfilment is tracked on orders).
- Listing/detail/home are rendered per request (live counts), so no stale price/count can be served.
- Seller UI to create listings and image upload move to Phase 6 (dashboards); the validated input schema is ready.

### Verification status
- **Verified here:** 138 unit tests; 7 deliberately injected domain bugs → 6 caught, 1 equivalent mutant; syntax of every file; TypeScript logic pass with stubs; no unused imports.
- **NOT verified here (no internet, no PostgreSQL, no browser):** `npm install`, `next build`, ESLint, **the SQL** (migration 0003 + `queries.ts` + seed scripts), the Playwright tests, real rendering/RTL appearance of the new pages, Vercel cron behavior.

## [Phase 2] — Database & Authentication
### Added
- **Database:** PostgreSQL schema via plain SQL migrations (`src/db/migrations`): users, roles, OTP challenges, sessions, rate limits, buyer/seller profiles, seller verifications, categories (+ seed), audit log. Migration runner with checksums, advisory lock and immutability checks (`npm run db:migrate`).
- **Phone OTP login** (`/login`): one flow for sign-in and sign-up, Iranian mobile normalization, 6-digit HMAC-stored code, 120 s expiry, 5 attempts, single use, resend cooldown, per-phone and per-IP rate limits, enumeration-resistant responses.
- **Sessions:** random 256-bit token (SHA-256 stored), HttpOnly/Secure/SameSite=Lax (`__Host-` in production), rotation on login, idle + absolute expiry, logout and log-out-everywhere.
- **Roles:** buyer / seller / moderator / support / admin / super_admin with server-side `requireSession` / `requireRole`.
- **SMS abstraction:** `SmsProvider` port, development-only `MockSmsProvider` (guarded by env validation), `NotConfiguredSmsProvider` (fails closed in production).
- **UI:** login form (phone → code, dev code box, resend countdown), `/account`, header shows account/login state (client-side check so public pages stay cacheable).
- `/api/auth/session` (no-store), `/api/cron/cleanup` (Bearer `CRON_SECRET`) + `vercel.json` daily cron.
- Dev seed (`npm run db:seed:dev`) with clearly fictional users; refuses production/preview/remote DBs.
- Tests: **65 new unit tests (87 total, all passing here)**: 32-test auth behavior suite (in-memory) that is re-run against real Postgres when `TEST_DATABASE_URL` is set (+32 more, **not run here**), migrations planner, phone, OTP, token, roles, redirect, IP, cron-auth, env. CI job `integration` with a Postgres service.
- Docs: `docs/DATABASE.md`, `docs/SECURITY_PHASE2.md`, rewritten `docs/SETUP.md`.

### Deviations from PROJECT_SPEC (Phase 0)
- **`postgres` (postgres.js) + plain SQL migrations instead of Drizzle ORM/drizzle-kit.** drizzle-kit could not be run in the build environment and hand-written snapshots would break future `generate`. SQL is the single source of truth; no schema duplication.
- **Rate limiting in Postgres (atomic upsert) instead of Upstash Redis** — one less service to buy/configure; behind the `RateLimiter` interface so Redis can replace it later.
- No signing `SESSION_SECRET`: sessions are random tokens looked up by hash.

### Defaults applied (open questions not yet answered)
- Q3: sellers need admin verification (`seller_profiles.verification_status`, enforced when listings/offers arrive).
- Q4: admin UI will be minimal (Phase 6); role model and guards exist now.
- Q8: ratings/badges only from real data (no such UI yet).
- Iran-only phone numbers (`+989XXXXXXXXX`) assumed.

### Verification status
- **Verified here:** all unit tests executed (auth behavior suite in-memory, 6 deliberately injected security bugs → 5 caught, 1 equivalent mutant), TypeScript syntax/logic pass with stubs.
- **NOT verified here (no internet, no PostgreSQL):** `npm install`, `next build`, ESLint, the **SQL itself** (migrations + `pg-store.ts`; covered by the integration test which must be run), real browser behavior of the login form and cookies, Vercel deployment.

## [Phase 1] — Foundation & Design System
### Added
- Next.js (App Router) + TypeScript + Tailwind CSS project, RTL/Persian (`lang="fa" dir="rtl"`), Vazirmatn font.
- Design tokens from the UI references; UI kit: Button, Chip, Card, ProgressBar, QuantityStepper, Tabs, form fields, Skeleton, EmptyState.
- Layout: sticky Header with accessible mobile menu, Footer, SkipLink, Logo (placeholder mark).
- Pages: foundation home, `/design-system` showcase (hidden in production), 404, error, global error, loading, `/offline`, "coming soon" placeholders for later-phase routes.
- PWA base: manifest, placeholder icons, minimal offline-only service worker (caches nothing private).
- Persian utilities (`src/lib/persian.ts`): digit normalization, number/toman formatting, Jalali dates, remaining time, search normalization, safe whole-number parsing.
- Environment validation (`env.schema.ts`) incl. hard guard against mock SMS in production/preview; startup check via `instrumentation.ts`.
- Baseline security headers; CI workflow (lint, typecheck, test, build); `.env.example`; docs (`SETUP.md`, `DESIGN_SYSTEM.md`).
- 22 unit tests (Persian utils, env guard).

### Deviations from PROJECT_SPEC (Phase 0)
- **i18n:** plain typed message module `src/messages/fa.ts` instead of next-intl (Persian-only for now; easy to migrate).
- **Jalali:** built-in `Intl` (`fa-IR-u-ca-persian`) instead of `date-fns-jalali` (fewer dependencies).
- **Strict CSP** (nonce-based) postponed to Phase 7; baseline headers are active now.
- Orange tone darkened for AA contrast (see `docs/DESIGN_SYSTEM.md`).

### Verification status
- Verified here: TypeScript syntax/logic pass with stubs, 22 unit tests executed via esbuild + shim, icons visually checked.
- **Not verified here (no internet in the build environment):** `npm install`, `next build`, ESLint, real Vitest run, visual check in a browser, Lighthouse/axe. Run the commands in `docs/SETUP.md` and report any error.

## [Phase 0] — Discovery & Specification
- `PROJECT_SPEC.md`, `docs/OPEN_QUESTIONS.md`, UI reference images, original brief.
