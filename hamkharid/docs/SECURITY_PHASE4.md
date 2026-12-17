# Security notes — Phase 4 (requests & offers)

Engineering checklist, **not** a security audit.

| Risk | Control |
|---|---|
| Competitors reading each other's offers (IDOR/BOLA) | Offers are returned only through owner-scoped / seller-scoped queries; the public request query returns only a **count**; covered by an integration test |
| Editing/cancelling/selecting on someone else's request | Every command filters by `buyer_user_id` / `seller_profile_id` **inside the SQL** and locks the row (`FOR UPDATE`); unknown or foreign ids behave like "not found" |
| Seller offering on their own request | `canSubmitOffer` (domain) **and** `buyer_user_id <> seller user` inside `submitOffer` |
| Unverified/non-seller users offering | Server action requires the `seller` role **and** `verification_status = verified`; UI hiding is not the control |
| Bait-and-switch (seller edits after the buyer looked) | Selection carries the offer **version**; mismatch is refused. Selected offers are locked against edit/withdraw |
| Race conditions (two selections, edit vs select) | One transaction with the request row locked; DB `CHECK` + composite FK make an inconsistent state unrepresentable; parallel-selection integration test |
| Mass assignment (status, version, seller id, buyer id in the form) | Parsers read only the documented fields; ids come from the session; tests prove extra fields are ignored |
| Numeric abuse (floats, negatives, huge numbers, "1.5" → 15) | `parseWholeNumber` accepts a separator only as proper 3-digit grouping; every field has min/max; DB `CHECK`s repeat the ranges; money is integer toman |
| Stored XSS / HTML in text | Stored as plain text, rendered by React (escaped); control characters stripped; no `dangerouslySetInnerHTML` |
| Malicious links in requests | `https:` only, no credentials, must contain a dot, ≤ 500 chars (also a DB `CHECK`); rendered with `rel="nofollow noopener noreferrer ugc"`; the server **never fetches** the URL (no SSRF) |
| Spam / flooding | 5 requests/hour/user, ≤ 20 open requests, 30 offers/hour/seller, 20 support actions/minute, search brake per IP |
| Buyer identity leaks | Public rows contain no user id/phone; verified by test (`JSON` of public rows does not contain the buyer id) |
| Hidden content | Cancelled requests visible to the owner only; removed to nobody; drafts do not exist; demo rows hidden in production |
| Cron abuse | `/api/cron/requests` needs Bearer `CRON_SECRET`; idempotent |

## Residual risks
1. **Off-platform deals:** buyers/sellers can write phone numbers in free text. A later phase may add detection or in-app messaging.
2. **Budget visibility:** target/max price is public by design (as in the mockups). See Q14.
3. **Fake offers / fraud by verified sellers:** relies on the (Phase 6) verification process and moderation; there is no rating system yet.
4. A seller who cannot honor a **selected** offer cannot withdraw it (by design, to protect the buyer); an admin/support path is needed (Phase 6).
5. The SQL (`src/requests/queries.ts`, migration `0004`) is covered by `queries.pg.test.ts`, which **must be run** against PostgreSQL.
