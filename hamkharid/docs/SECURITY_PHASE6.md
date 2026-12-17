# Phase 6 — security notes

## Authorization
- **Every admin page and every admin Server Action checks its own permission** on the server (`requirePagePermission`, `requirePermission`). A Server Action is a public POST endpoint, and a shared layout is not re-run on client navigation, so hiding buttons or relying on the layout would not be security. Users without permission get a **404**.
- Seller actions check `verification_status = 'verified'` **inside the database transaction** (row locked), so a suspension cannot be raced by an in-flight listing.
- Ownership is part of the SQL `WHERE` (notifications by `user_id`, listings by `seller_profile_id`, tickets by order membership), not a check done after loading.
- Rate limits (Postgres): seller registration 5/day, listings 10/hour, cancels 20/hour, tickets 5/hour, reports 10/hour, profile 20/hour, notifications 120/10 min, admin actions 300/hour.

## Uploads
- Type is decided from **magic bytes**, never from the file name or the browser's Content-Type; SVG and anything else is refused (SVG can carry scripts).
- Limits: 3 files, 2 MB each, 4 MB total (checked before anything is stored). Object keys are built only from our own ids + random hex. After upload the returned URL must be `https://*.public.blob.vercel-storage.com` before it is saved (the table also has an `https` CHECK). Files are never written to the server disk.
- Images are shown with `referrerPolicy="no-referrer"` (existing `ProductImage`).

## Data minimization / privacy
- Seller verification collects no ID scans or bank data. The admin sees the seller's phone (needed to contact them) and nothing else personal.
- Audit rows hold ids and action names, **never phone numbers, OTPs, tokens or free text**. `grant-role` logs the user id, not the phone.
- Notification `params` are sanitized (short plain values) and the template is Persian text in code, so user content is rendered as escaped text by React (no HTML injection). Notification `link` accepts **internal paths only** (code + DB `CHECK`): no open redirect.
- Notifications are deleted after 180 days.

## Abuse
- One live report per user per item (unique partial index); report/ticket texts are length-limited; max 5 open tickets per user.
- Moderation "remove" never touches money. Existing orders keep their normal lifecycle.

## Residual risks (please read)
1. **The Blob adapter and the upload path were not run here** (no network). Test an upload on a Vercel preview with a real token.
2. Staff accounts are protected only by phone OTP like everyone else. Consider extra protection (second factor, IP allow-list) before real launch.
3. A suspended seller's existing orders stall (cannot ship); staff must handle them manually until Q17/Q18 are decided.
4. Listings are published without pre-moderation (only verified sellers can publish). Fraud depends on verification + reports.
5. No CSP yet (planned for Phase 7); inline scripts are not used by the new pages.
