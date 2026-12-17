# Security notes — Phase 2 (authentication)

This is an engineering checklist, **not** a security audit or certification.

## What is implemented
| Risk | Control |
|---|---|
| OTP guessing | 6-digit random code, **120 s** expiry, **5 wrong attempts** then locked, attempts counted atomically *before* comparing |
| OTP replay | Single use (atomic `consumed_at`), a new code invalidates older ones, code hash is bound to challenge id + phone |
| OTP stored in DB leak | Only an HMAC (keyed with `OTP_HASH_SECRET`) is stored |
| Static/universal code | None. Codes come from `crypto.randomInt` |
| SMS abuse / cost | Per-phone 5/hour, per-IP 20/hour, 60 s resend cooldown; verify limits per phone (10/15 min) and per IP (30/15 min) |
| Account enumeration | One flow for login + sign-up; identical responses for known/unknown numbers; cooldown is derived from challenges (which exist for every number) |
| Session theft/fixation | 256-bit random token; only its SHA-256 is stored; **new token on every login** and the old one is revoked; `HttpOnly`, `Secure` (prod), `SameSite=Lax`, `__Host-` prefix in production |
| Long-lived sessions | 7-day idle + 30-day absolute expiry; logout and "log out everywhere"; suspended users lose access immediately |
| CSRF | `SameSite=Lax` + Next.js Server Actions' built-in Origin check; no state-changing GET routes |
| Open redirect | `?next=` accepts only same-site relative paths (tests cover `//`, `\`, tabs, schemes) |
| Mock OTP in production | Cannot start: env validation throws; second guard `isMockSmsActive`; dev code box only renders if the server returned a code |
| Secrets in logs | Only error *types* are logged; OTPs, tokens, phones are never logged (production provider fails closed) |
| IDOR/role escalation | Role checks are server-side (`requireRole`); users cannot set their own roles; non-admins get 404 on admin pages |
| Cron endpoint abuse | Bearer `CRON_SECRET`, constant-time compare, fails closed when unset |
| SQL injection | All queries parameterized |

## Known limitations / residual risks
1. **No real SMS provider yet.** In production, login cannot send codes until an adapter is added (`SmsProvider`). Mock SMS is blocked in production by design.
2. **SMS pumping / toll fraud** is only limited by rate limits. Add a CAPTCHA/Turnstile and a provider-side spend cap before launch.
3. **6-digit codes** can be brute-forced *offline* if the database leaks within the 2-minute window (HMAC key helps). Short expiry + attempt cap are the main protection.
4. **IP-based limits** trust `x-forwarded-for`, which is reliable on Vercel but not behind other proxies. Shared/mobile-carrier NAT IPs may hit per-IP limits.
5. Rate limits use **fixed windows** (a burst up to 2× the limit can occur across a window boundary) and write to Postgres.
6. No admin 2FA, no session/device list UI, no login notification yet.
7. Audit logs are append-only by convention, not cryptographically tamper-proof.
8. A strict CSP (nonces) is planned for Phase 7.
9. The Postgres SQL is covered by integration tests that **must be run** (CI job `integration`, or locally with `TEST_DATABASE_URL`).
