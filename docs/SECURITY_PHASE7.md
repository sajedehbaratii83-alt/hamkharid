# Phase 7 — hardening notes and consolidated residual risks

## Added in Phase 7
- **Content-Security-Policy with a per-request nonce** (`src/middleware.ts`, `src/lib/csp.ts`). Default mode is **report-only**: nothing can be blocked by mistake. `CSP_MODE=enforce` turns it on, `off` disables it. Policy: scripts only from self + nonce (`strict-dynamic`), no `eval` in production, images from self/data/blob/our Blob store, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `upgrade-insecure-requests`. `form-action` is intentionally unset (the payment redirect after a Server Action would be blocked).
- Extra headers: `Cross-Origin-Opener-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`; **`Cache-Control: private, no-store`** on `/account`, `/admin`, `/checkout`, `/support` and `/api`.
- `GET /api/health` (database reachability, no details), `sitemap.xml` (public, verified, non-demo items only), stricter `robots.txt` (private areas disallowed).
- `docs/LAUNCH_CHECKLIST.md` (Persian).

## Why CSP is not enforced by default
A nonce-based CSP needs every page to be rendered per request. Next.js pages that are statically prerendered cannot carry a per-request nonce, so enforcing could silently block the site's own scripts. I could not run the site in a browser here, so the safe default is report-only until you have checked the console on a Preview deployment.

## Consolidated residual risks (all phases)
1. **Nothing was run end-to-end here**: no `npm install`, build, Postgres, browser or real upload. Only pure-logic unit tests ran (this is the biggest risk; run the checklist step 1).
2. **Payments are sandbox only.** No real gateway adapter, no approved money policy (Q1, Q2, Q9, Q16–Q21).
3. **Login depends on SMS.** Only the mock SMS provider exists; production needs a real provider.
4. Staff accounts use phone OTP like everyone else (no second factor).
5. A suspended seller's existing orders stall until staff act manually (Q26).
6. Listings are published without pre-moderation (Q23); fraud control = seller verification + reports + removal.
7. No CAPTCHA/bot protection beyond Postgres rate limits; add Vercel Firewall rules/BotID before a public launch if abuse appears.
8. Rate limits use the database (one write per hit): fine for early traffic, move to Redis/Upstash if it becomes load.
9. No security audit or penetration test has been done. This list is not a certification.
