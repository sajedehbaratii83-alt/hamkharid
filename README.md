# همخرید (HamKharid)

Persian-first group-buying + buyer-request (RFQ) marketplace. Responsive website and installable PWA, deployed on Vercel.

**Current phase:** 7 — Hardening & launch readiness (payments still sandbox only; **not ready for real money**, see the launch checklist)

## Quick start (laptop, one command)
See [`docs/LOCAL_RUN_FA.md`](docs/LOCAL_RUN_FA.md) (Persian, step by step): `docker compose up -d && npm run setup:local && npm run dev`.

## Quick start (manual)
```bash
npm install
cp .env.example .env.local   # then fill DATABASE_URL, OTP_HASH_SECRET, ENABLE_MOCK_SMS=true
npm run db:migrate
npm run db:seed:dev && npm run db:seed:demo   # optional dev data
npm run dev
```
Full instructions: [`docs/SETUP.md`](docs/SETUP.md)

## Docs
- [`PROJECT_SPEC.md`](PROJECT_SPEC.md) — full specification (Phase 0)
- [`docs/OPEN_QUESTIONS.md`](docs/OPEN_QUESTIONS.md) — decisions needed from the owner
- [`docs/LAUNCH_CHECKLIST.md`](docs/LAUNCH_CHECKLIST.md) — what must be done before launch (Persian)
- [`docs/SECURITY_PHASE7.md`](docs/SECURITY_PHASE7.md) — CSP, headers and consolidated residual risks
- [`docs/DASHBOARDS_ADMIN.md`](docs/DASHBOARDS_ADMIN.md) — dashboards, seller verification, admin permissions, notifications
- [`docs/SECURITY_PHASE6.md`](docs/SECURITY_PHASE6.md) — Phase 6 security notes and residual risks
- [`docs/ORDERS_PAYMENTS.md`](docs/ORDERS_PAYMENTS.md) — payment policy, order lifecycle, refunds (**read first**)
- [`docs/SECURITY_PHASE5.md`](docs/SECURITY_PHASE5.md) — payments security notes
- [`docs/REQUESTS.md`](docs/REQUESTS.md) — requests, offers, privacy matrix, state machines
- [`docs/SECURITY_PHASE4.md`](docs/SECURITY_PHASE4.md) — requests/offers security notes
- [`docs/MARKETPLACE.md`](docs/MARKETPLACE.md) — group-buy rules, statuses, search
- [`docs/SECURITY_PHASE3.md`](docs/SECURITY_PHASE3.md) — marketplace security notes
- [`docs/DATABASE.md`](docs/DATABASE.md) — schema, conventions, migrations
- [`docs/SECURITY_PHASE2.md`](docs/SECURITY_PHASE2.md) — auth security notes and residual risks
- [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) — tokens, rules, components
- [`docs/ui-reference/`](docs/ui-reference) — UI source-of-truth images
- [`CHANGELOG.md`](CHANGELOG.md)
test preview
test preview

## Phases
0 Spec ✅ · 1 Foundation ✅ · 2 DB+Auth ✅ · 3 Marketplace ✅ · 4 Requests+Offers ✅ · 5 Orders+Payment ✅ (sandbox) · 6 Dashboards+Admin · 7 Hardening
