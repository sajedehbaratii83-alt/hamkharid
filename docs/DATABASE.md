# Database (Phase 2)

PostgreSQL 13+ (Neon on Vercel for production). SQL migrations are the source of truth; the app talks to the DB with
[`postgres`](https://github.com/porsager/postgres) (parameterized queries only — no string-built SQL).

## Tables

```mermaid
erDiagram
  users ||--o{ user_roles : has
  users ||--o{ sessions : has
  users ||--o| buyer_profiles : has
  users ||--o| seller_profiles : owns
  seller_profiles ||--o{ seller_verifications : "reviewed via"
  users ||--o{ audit_logs : "acts in"
  categories ||--o{ categories : parent
  auth_challenges }o--|| users : "by phone (no FK, exists before the user)"
  rate_limits {
    text key
    timestamptz window_start
    int count
  }
```

| Table | Purpose | Notes |
|---|---|---|
| `users` | One row per phone number | `phone_e164` unique, format-checked; `status` active/suspended/deleted |
| `user_roles` | Roles per user | buyer, seller, moderator, support, admin, super_admin. Everyone gets `buyer` |
| `auth_challenges` | One row per SMS code | stores **HMAC of the code**, attempts, expiry, `consumed_at` (single use) |
| `sessions` | Logged-in browsers | stores **SHA-256 of the token**; idle + absolute expiry; revocable |
| `rate_limits` | Fixed-window counters | keys are hashed identifiers, never raw phone/IP |
| `buyer_profiles` / `seller_profiles` / `seller_verifications` | Role data | seller must be `verified` before publishing (enforced in later phases) |
| `categories` | Reference data | seeded by migration `0002` |
| `audit_logs` | Append-only security trail | no OTPs, tokens or raw phones |

### Added in Phase 3 (migration `0003_marketplace.sql`)
| Table | Purpose | Notes |
|---|---|---|
| `products` | Catalog item of a seller | `search_text` (normalized, GIN trigram index), `status`, `is_demo` |
| `product_media` | Images | `url` must be `https://` (CHECK), `alt_text` required |
| `group_purchases` | A group-buy offer for a product | threshold (`min_total_quantity`), per-buyer limits, window, shipping, reference price, status CHECK |
| `group_price_tiers` | Price ladder | unique `(group_purchase_id, min_quantity)`; ordering rules enforced in the domain layer |
| `group_participants` | Interest / confirmed buyers | unique `(group_purchase_id, user_id)`; status interested/confirmed/withdrawn; partial index on confirmed |
| `content_reports` | Moderation hook | reason/status CHECKs; review UI comes later |

Requires the `pg_trgm` extension (available on Neon and the official Postgres image).

### Added in Phase 4 (migration `0004_requests_offers.sql`)
| Table | Purpose | Notes |
|---|---|---|
| `buyer_requests` | Buyer's request (RFQ) | `search_text` (trigram index); CHECKs on ranges, `https` link, price order; **`selected_offer_id` consistent with status**; composite FK to `seller_offers (id, request_id)` |
| `seller_offers` | One offer per seller per request | `UNIQUE (request_id, seller_profile_id)`, `version` (incremented on edit), `min_quantity` / `available_quantity`, validity `expires_at` |
| `offer_price_tiers` | Volume pricing of an offer | first tier starts at the offer's minimum quantity (domain rule), unique per `(offer_id, min_quantity)` |
| `request_supporters` | Other buyers' non-binding demand | unique per `(request_id, user_id)`, status active/withdrawn |

`content_reports.entity_type` now also accepts `offer`.

### Added in Phase 5 (migration `0005_orders_payments.sql`)
| Table | Purpose | Notes |
|---|---|---|
| `orders` | A purchase (group buy or RFQ) | item snapshot, amounts with `CHECK` (`subtotal = unit × qty`, `total = subtotal + shipping`), shipping address (personal data), status `CHECK`, `UNIQUE (buyer, idempotency_key)`, partial unique indexes: one live order per buyer+group and per offer |
| `payments` | Payment attempts | `UNIQUE (provider, provider_ref)`, **partial unique index: one `verified` payment per order** |
| `payment_events` | Every provider event received | `UNIQUE (provider, event_id)` makes webhooks idempotent |
| `refunds` | Refund outbox | `UNIQUE (payment_id, reason)`, status pending/succeeded/failed, attempts |
| `shipments` | Carrier + tracking | one per order |
| `order_events` | Append-only status history | who/when/from/to |
| `test_gateway_transactions`, `test_gateway_refunds` | **Dev-only fake gateway** | never used in production |

### Added in Phase 6 (migration `0006_dashboards_admin.sql`)
| Table / change | Purpose | Notes |
|---|---|---|
| `notifications` | In-app notifications | `kind` CHECK, `params` jsonb object, `link` CHECK = internal path only, partial index on unread |
| `support_tickets` | Support requests | category/status CHECK, length CHECKs, optional `order_id` (must belong to the user: checked in the query) |
| `seller_profiles` + `service_regions` | Seller onboarding | length CHECKs |
| `seller_verifications` + `legal_name`, `business_type`, `license_number` | What the seller declared | **one pending request per seller** (partial unique index) |
| `content_reports` + `resolution_note` | Moderation | **one live report per user per item** (partial unique index) |

Later phases add: disputes, payouts…

## Conventions
- UUID primary keys (`gen_random_uuid()`), `timestamptz` everywhere (UTC), Jalali only at display time.
- Enums are `TEXT` + `CHECK` (easy to extend with a new migration).
- **Money (later phases) = integer toman**, never floats.
- Foreign keys: `CASCADE` for owned data (sessions), `RESTRICT`/`SET NULL` where history must survive.
- All times used by auth logic are passed from the app (`now()` is injected), which makes behavior testable.

## Migrations
Files: `src/db/migrations/NNNN_description.sql`, applied in order by `npm run db:migrate`.
- Each file runs in its own transaction, under an advisory lock (two deployments cannot migrate at once).
- Applied files are **immutable**: their SHA-256 is recorded in `schema_migrations`; editing an applied file makes the
  runner fail. Fix mistakes with a **new** migration.
- Migrations are forward-only. To undo something, write a new migration. Production safety net: Neon point-in-time restore.
- Never edit production tables by hand.

## Seed data
- **Reference data** (categories) is part of migration `0002` and runs everywhere.
- **Demo users** (`npm run db:seed:dev`) are clearly fictional (`[نمونه] ...`, phones `+98900000000x`), only for local/dev
  databases. The script refuses production/preview and non-local hosts unless `--allow-remote`.
