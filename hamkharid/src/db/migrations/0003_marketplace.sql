-- 0003_marketplace.sql
-- Phase 3: products, media, group purchases, price tiers, participants, content reports.
-- Money is stored as integer toman (max ~2 billion per unit); never floats.
-- "confirmed" participants count toward the threshold; "interested" ones do NOT (no payment yet).

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE products (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_profile_id uuid NOT NULL REFERENCES seller_profiles (id) ON DELETE RESTRICT,
  category_id       uuid NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  title             text NOT NULL,
  brand             text,
  model             text,
  description       text NOT NULL DEFAULT '',
  specs             jsonb NOT NULL DEFAULT '[]'::jsonb,
  warranty_months   integer,
  -- Normalized copy of title/brand/model/category used ONLY for searching (original text is untouched).
  search_text       text NOT NULL,
  is_demo           boolean NOT NULL DEFAULT false,
  status            text NOT NULL DEFAULT 'draft',
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT products_title_len CHECK (char_length(title) BETWEEN 3 AND 150),
  CONSTRAINT products_description_len CHECK (char_length(description) <= 5000),
  CONSTRAINT products_specs_array CHECK (jsonb_typeof(specs) = 'array'),
  CONSTRAINT products_warranty_range CHECK (warranty_months IS NULL OR warranty_months BETWEEN 0 AND 120),
  CONSTRAINT products_status_valid CHECK (status IN ('draft', 'active', 'archived', 'removed'))
);
CREATE INDEX products_search_trgm_idx ON products USING gin (search_text gin_trgm_ops);
CREATE INDEX products_seller_idx ON products (seller_profile_id);
CREATE INDEX products_category_idx ON products (category_id) WHERE status = 'active';

CREATE TABLE product_media (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  url        text NOT NULL,
  alt_text   text NOT NULL,
  width      integer,
  height     integer,
  sort_order integer NOT NULL DEFAULT 0,
  CONSTRAINT product_media_url_https CHECK (url ~ '^https://' AND char_length(url) <= 2048),
  CONSTRAINT product_media_alt_present CHECK (char_length(btrim(alt_text)) > 0)
);
CREATE INDEX product_media_product_idx ON product_media (product_id, sort_order);

CREATE TABLE group_purchases (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id           uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  status               text NOT NULL DEFAULT 'draft',
  -- The group succeeds when CONFIRMED quantity >= min_total_quantity.
  min_total_quantity   integer NOT NULL,
  max_total_quantity   integer,
  min_per_buyer        integer NOT NULL DEFAULT 1,
  max_per_buyer        integer,
  starts_at            timestamptz NOT NULL,
  ends_at              timestamptz NOT NULL,
  shipping_fee_toman   integer NOT NULL DEFAULT 0,
  delivery_days_min    integer,
  delivery_days_max    integer,
  coverage             text,
  -- Seller-declared reference price; shown (with a discount %) only when higher than the group price.
  reference_price_toman integer,
  is_demo              boolean NOT NULL DEFAULT false,
  closed_at            timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT group_purchases_status_valid CHECK (
    status IN ('draft', 'active', 'threshold_reached', 'closed_successful', 'expired_failed', 'cancelled')
  ),
  CONSTRAINT group_purchases_min_total_range CHECK (min_total_quantity BETWEEN 1 AND 1000000),
  CONSTRAINT group_purchases_max_total_valid CHECK (max_total_quantity IS NULL OR max_total_quantity >= min_total_quantity),
  CONSTRAINT group_purchases_per_buyer_valid CHECK (
    min_per_buyer >= 1 AND (max_per_buyer IS NULL OR max_per_buyer >= min_per_buyer)
  ),
  CONSTRAINT group_purchases_dates_valid CHECK (ends_at > starts_at),
  CONSTRAINT group_purchases_shipping_range CHECK (shipping_fee_toman BETWEEN 0 AND 2000000000),
  CONSTRAINT group_purchases_delivery_valid CHECK (
    (delivery_days_min IS NULL) = (delivery_days_max IS NULL)
    AND (delivery_days_min IS NULL OR (delivery_days_min >= 0 AND delivery_days_min <= delivery_days_max))
  ),
  CONSTRAINT group_purchases_reference_price_valid CHECK (
    reference_price_toman IS NULL OR reference_price_toman BETWEEN 1 AND 2000000000
  )
);
CREATE INDEX group_purchases_status_ends_idx ON group_purchases (status, ends_at);
CREATE INDEX group_purchases_product_idx ON group_purchases (product_id);

-- Unit price that applies once the group's confirmed quantity reaches min_quantity.
-- Rules (first tier starts at 1, prices strictly decrease) are enforced in the domain layer.
CREATE TABLE group_price_tiers (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_purchase_id uuid NOT NULL REFERENCES group_purchases (id) ON DELETE CASCADE,
  min_quantity      integer NOT NULL,
  unit_price_toman  integer NOT NULL,
  CONSTRAINT group_price_tiers_unique UNIQUE (group_purchase_id, min_quantity),
  CONSTRAINT group_price_tiers_min_quantity_valid CHECK (min_quantity >= 1),
  CONSTRAINT group_price_tiers_price_valid CHECK (unit_price_toman BETWEEN 1 AND 2000000000)
);

CREATE TABLE group_participants (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_purchase_id uuid NOT NULL REFERENCES group_purchases (id) ON DELETE CASCADE,
  user_id           uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  quantity          integer NOT NULL,
  status            text NOT NULL DEFAULT 'interested',
  confirmed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT group_participants_unique UNIQUE (group_purchase_id, user_id),
  CONSTRAINT group_participants_quantity_range CHECK (quantity BETWEEN 1 AND 10000),
  CONSTRAINT group_participants_status_valid CHECK (status IN ('interested', 'confirmed', 'withdrawn'))
);
CREATE INDEX group_participants_confirmed_idx ON group_participants (group_purchase_id) INCLUDE (quantity) WHERE status = 'confirmed';
CREATE INDEX group_participants_user_idx ON group_participants (user_id);

-- Moderation hook: anyone logged in can report a listing; review UI arrives in a later phase.
CREATE TABLE content_reports (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  entity_type      text NOT NULL,
  entity_id        uuid NOT NULL,
  reason           text NOT NULL,
  details          text,
  status           text NOT NULL DEFAULT 'open',
  created_at       timestamptz NOT NULL DEFAULT now(),
  reviewed_by      uuid REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at      timestamptz,
  CONSTRAINT content_reports_entity_valid CHECK (entity_type IN ('group_purchase', 'product', 'seller', 'request')),
  CONSTRAINT content_reports_reason_valid CHECK (reason IN ('fraud', 'inappropriate', 'wrong_info', 'other')),
  CONSTRAINT content_reports_status_valid CHECK (status IN ('open', 'reviewing', 'actioned', 'dismissed')),
  CONSTRAINT content_reports_details_len CHECK (details IS NULL OR char_length(details) <= 1000)
);
CREATE INDEX content_reports_open_idx ON content_reports (created_at DESC) WHERE status = 'open';
