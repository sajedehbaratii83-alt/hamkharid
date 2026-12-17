# Open Questions — Phase 0

Answer these (short answers are fine). Items 1, 2, 4, 5, 6 block **Phase 5**, not Phase 1.

| # | Question | Why it matters | My default if you say "you decide" |
|---|---|---|---|
| 1 | Does the buyer **pay immediately** when joining a group, or **only after** the group reaches its minimum? | Defines refunds, holds, seller settlement | Not assumed — money rule |
| 2 | If the threshold is **not met by the deadline**: auto-refund everyone, or something else? | Refund logic, legal exposure | Not assumed — money rule |
| 3 | Can any seller publish immediately, or must an **admin verify** first? | Fraud risk, onboarding UX | Admin approval required |
| 4 | Do you need a **working admin dashboard** in the first release? | Phase 6 scope/time | Minimal admin UI (seller verify, hide listing, disputes) |
| 5 | Which **payment gateway / merchant account** will be used? | Adapter design, callbacks | Stay abstract + test adapter |
| 6 | Do you have **final brand assets** (logo file in SVG/PNG, icon)? Images show a "همخرید" wordmark, but only inside screenshots | PWA icons, favicon, header | Rebuild wordmark as placeholder from screenshots |
| 7 | Group threshold counted in **units (عدد)** or **people (نفر)**? Group cards say نفر, requests say عدد | Core domain logic | Count **units**; also show number of participants |
| 8 | The mockups show **ratings, review counts, "top seller" badges, "+10k orders"**. Rules forbid fake data. OK to **show them only when backed by real data** (otherwise hidden)? | UI vs. integrity | Yes, hide until real data exists |

Confirm assumptions (reply "ok" if all right):
- Launch in Iran, prices in toman, Persian only.
- Shipping is set per seller (per listing/offer).
- One account can be both buyer and seller.

## Added in Phase 3
| # | Question | Why it matters | Default I used |
|---|---|---|---|
| 9 | **Price lock:** when the group reaches a cheaper tier, does *everyone* pay the final tier price, or does each buyer pay the price at the time they joined? | Core money rule for Phase 5 and what the UI promises | Not assumed. The UI only states the *current* tier price and the *next* tier, with no promise |
| 10 | **Shipping:** one flat fee per buyer order (as in the mockups), or per item? | Totals, refunds | Flat fee per buyer order |
| 11 | Which sellers may publish group buys: only **verified** sellers? Any maximum duration for a group buy? | Fraud risk, listing rules | Verified sellers only; no maximum duration |

## Added in Phase 4
| # | Question | Why it matters | Default I used |
|---|---|---|---|
| 12 | When several buyers join one request: does the **selected offer apply to everyone's combined quantity** (a group order) or only to the creator's quantity? | Offer pricing tiers and the Phase 5 order | Offers are priced and checked against the **aggregated demand** |
| 13 | Limits: request visibility 7/14/30 days (default 14), ≤ 20 open requests per user, 5 new per hour, offer validity 1–14 days (default 3) — acceptable? | Abuse control, UX | As listed |
| 14 | Should the buyer's **target / maximum price** be public (as in the mockups) or visible only to sellers who are logged in? | Negotiation leverage, privacy | Public |
| 15 | **Seller registration and verification:** what documents/steps? Who approves (you / staff)? Needed before real sellers can make offers | Phase 6 scope, launch readiness | Admin approval (Q3 default); built in Phase 6 |

## Added in Phase 5 (money — please decide before any real launch)
Phase 5 was built with these as **configuration** (`PAYMENT_POLICY_JSON`), not as hidden decisions. The values in `.env.example` are sandbox placeholders.

| # | Question | Why it matters | Sandbox placeholder |
|---|---|---|---|
| 1, 2, 9, 10 | Still open (payment timing, failed threshold, price lock, shipping) | See the policy table in `docs/ORDERS_PAYMENTS.md` | `pay_on_join`, `refund_all`, `final_tier_for_all`, flat fee per order |
| 16 | **Which payment gateway/merchant?** Does it support server-side verification, programmatic refunds, authorization/capture? | Real adapter, `pay_after_threshold`, refund automation | none (test provider only) |
| 17 | **Seller payouts and commission:** when are sellers paid (after delivery?), what commission, who holds the money (escrow)? | Settlement, legal/accounting | not implemented |
| 18 | **Disputes and returns** after delivery: window, who decides, who pays shipping? | Refund rules, moderation | not implemented |
| 19 | If the buyer **never confirms delivery**, when does the order auto-complete? | Seller cash flow | not implemented (only `completionGraceDays` after confirmation) |
| 20 | **Invoices / VAT**, required legal texts, e-trust (enamad) | Compliance | not implemented |
| 21 | Cancel window and withdrawal rules (policy fields `buyerCancelUntil`, `groupBuyWithdrawBeforeClose`) and payment window minutes | Buyer/seller fairness | before_shipping, withdraw allowed, 30 min |

## Added in Phase 6 (defaults used because you said "decide yourself")
| # | Question | Why it matters | Default I used |
|---|---|---|---|
| 15 | Seller verification steps / who approves | Real sellers | **Answered by default:** admin approves; we collect only legal name, individual/company, optional license number |
| 22 | Who are the first staff (admin / moderator / support)? | Someone must review sellers before launch | Granted with `npm run user:role` |
| 23 | Should listings be **pre-approved** by staff before going public? | Fraud vs. speed | No: verified sellers publish immediately; reports + removal afterwards |
| 24 | Should sellers be able to **edit** a published listing (price/deadline)? | Price promise to buyers | No editing; cancel only before the first order |
| 25 | Notifications by **SMS/email**? Which provider? | Buyers may miss in-app notices | In-app only |
| 26 | What happens to a **suspended seller's existing orders** (who ships, who refunds)? | Money and customer trust | Nothing automatic; staff handle by hand through support |

