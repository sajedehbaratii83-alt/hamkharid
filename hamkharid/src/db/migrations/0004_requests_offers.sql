-- 0004_requests_offers.sql
-- Phase 4: buyer requests (RFQ), seller offers with price tiers, demand supporters.
-- Money = integer toman. Submitting a request or an offer is NOT an order or a payment.
-- Privacy rule (enforced in queries): offers are visible only to the request owner and to
-- the seller who made them; everyone else sees just the NUMBER of offers.

CREATE TABLE buyer_requests (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_user_id           uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  category_id             uuid NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  title                   text NOT NULL,
  brand                   text,
  model                   text,
  reference_url           text,
  description             text NOT NULL DEFAULT '',
  notes                   text NOT NULL DEFAULT '',
  quantity                integer NOT NULL,
  unit                    text NOT NULL DEFAULT 'piece',
  flexible_quantity       boolean NOT NULL DEFAULT false,
  target_unit_price_toman integer,
  max_unit_price_toman    integer,
  price_negotiable        boolean NOT NULL DEFAULT false,
  delivery_city           text NOT NULL,
  delivery_method         text NOT NULL DEFAULT 'shipping',
  needed_within_days      integer NOT NULL,
  urgency                 text NOT NULL DEFAULT 'normal',
  -- Normalized copy used ONLY for searching.
  search_text             text NOT NULL,
  status                  text NOT NULL DEFAULT 'open',
  selected_offer_id       uuid,
  expires_at              timestamptz NOT NULL,
  is_demo                 boolean NOT NULL DEFAULT false,
  closed_at               timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT buyer_requests_title_len CHECK (char_length(title) BETWEEN 3 AND 150),
  CONSTRAINT buyer_requests_description_len CHECK (char_length(description) <= 500),
  CONSTRAINT buyer_requests_notes_len CHECK (char_length(notes) <= 1000),
  CONSTRAINT buyer_requests_url_https CHECK (reference_url IS NULL OR (reference_url ~ '^https://' AND char_length(reference_url) <= 500)),
  CONSTRAINT buyer_requests_quantity_range CHECK (quantity BETWEEN 1 AND 100000),
  CONSTRAINT buyer_requests_unit_valid CHECK (unit IN ('piece', 'pack', 'pair', 'set', 'kg', 'liter', 'meter')),
  CONSTRAINT buyer_requests_target_price_range CHECK (target_unit_price_toman IS NULL OR target_unit_price_toman BETWEEN 1 AND 2000000000),
  CONSTRAINT buyer_requests_max_price_range CHECK (max_unit_price_toman IS NULL OR max_unit_price_toman BETWEEN 1 AND 2000000000),
  CONSTRAINT buyer_requests_price_order CHECK (
    target_unit_price_toman IS NULL OR max_unit_price_toman IS NULL OR max_unit_price_toman >= target_unit_price_toman
  ),
  CONSTRAINT buyer_requests_city_len CHECK (char_length(delivery_city) BETWEEN 2 AND 60),
  CONSTRAINT buyer_requests_delivery_method_valid CHECK (delivery_method IN ('shipping', 'pickup', 'any')),
  CONSTRAINT buyer_requests_needed_within_range CHECK (needed_within_days BETWEEN 1 AND 365),
  CONSTRAINT buyer_requests_urgency_valid CHECK (urgency IN ('normal', 'urgent')),
  CONSTRAINT buyer_requests_status_valid CHECK (
    status IN ('open', 'offer_selected', 'converted_to_order', 'expired', 'cancelled', 'removed')
  ),
  CONSTRAINT buyer_requests_expiry_valid CHECK (expires_at > created_at),
  -- A selected offer exists exactly when the request is in a "selected" state.
  CONSTRAINT buyer_requests_selected_consistent CHECK (
    (status IN ('offer_selected', 'converted_to_order')) = (selected_offer_id IS NOT NULL)
  )
);
CREATE INDEX buyer_requests_status_expires_idx ON buyer_requests (status, expires_at);
CREATE INDEX buyer_requests_buyer_idx ON buyer_requests (buyer_user_id, created_at DESC);
CREATE INDEX buyer_requests_category_idx ON buyer_requests (category_id) WHERE status = 'open';
CREATE INDEX buyer_requests_search_trgm_idx ON buyer_requests USING gin (search_text gin_trgm_ops);

CREATE TABLE seller_offers (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id         uuid NOT NULL REFERENCES buyer_requests (id) ON DELETE CASCADE,
  seller_profile_id  uuid NOT NULL REFERENCES seller_profiles (id) ON DELETE RESTRICT,
  -- Smallest total quantity the seller will serve, and the most the seller can supply.
  min_quantity       integer NOT NULL,
  available_quantity integer NOT NULL,
  shipping_fee_toman integer NOT NULL DEFAULT 0,
  delivery_days      integer NOT NULL,
  warranty_months    integer,
  terms              text NOT NULL DEFAULT '',
  status             text NOT NULL DEFAULT 'submitted',
  -- Incremented on every edit. A selection records the version the buyer saw.
  version            integer NOT NULL DEFAULT 1,
  expires_at         timestamptz NOT NULL,
  withdrawn_at       timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT seller_offers_one_per_seller UNIQUE (request_id, seller_profile_id),
  CONSTRAINT seller_offers_id_request_unique UNIQUE (id, request_id),
  CONSTRAINT seller_offers_min_quantity_range CHECK (min_quantity BETWEEN 1 AND 100000),
  CONSTRAINT seller_offers_available_valid CHECK (available_quantity >= min_quantity AND available_quantity <= 1000000),
  CONSTRAINT seller_offers_shipping_range CHECK (shipping_fee_toman BETWEEN 0 AND 2000000000),
  CONSTRAINT seller_offers_delivery_days_range CHECK (delivery_days BETWEEN 1 AND 90),
  CONSTRAINT seller_offers_warranty_range CHECK (warranty_months IS NULL OR warranty_months BETWEEN 0 AND 120),
  CONSTRAINT seller_offers_terms_len CHECK (char_length(terms) <= 1000),
  CONSTRAINT seller_offers_status_valid CHECK (status IN ('submitted', 'selected', 'withdrawn', 'rejected', 'accepted')),
  CONSTRAINT seller_offers_version_positive CHECK (version >= 1)
);
CREATE INDEX seller_offers_request_idx ON seller_offers (request_id) WHERE status IN ('submitted', 'selected');
CREATE INDEX seller_offers_seller_idx ON seller_offers (seller_profile_id, created_at DESC);

-- Volume pricing of an offer. The first tier starts at the offer's min_quantity
-- (enforced in the domain layer); prices strictly decrease as quantity grows.
CREATE TABLE offer_price_tiers (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id         uuid NOT NULL REFERENCES seller_offers (id) ON DELETE CASCADE,
  min_quantity     integer NOT NULL,
  unit_price_toman integer NOT NULL,
  CONSTRAINT offer_price_tiers_unique UNIQUE (offer_id, min_quantity),
  CONSTRAINT offer_price_tiers_min_quantity_valid CHECK (min_quantity >= 1),
  CONSTRAINT offer_price_tiers_price_valid CHECK (unit_price_toman BETWEEN 1 AND 2000000000)
);

-- The selected offer must belong to the SAME request (composite foreign key).
ALTER TABLE buyer_requests
  ADD CONSTRAINT buyer_requests_selected_offer_fk
  FOREIGN KEY (selected_offer_id, id) REFERENCES seller_offers (id, request_id);

-- Other buyers can add their (non-binding) demand to an existing request.
CREATE TABLE request_supporters (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES buyer_requests (id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  quantity   integer NOT NULL,
  status     text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT request_supporters_unique UNIQUE (request_id, user_id),
  CONSTRAINT request_supporters_quantity_range CHECK (quantity BETWEEN 1 AND 10000),
  CONSTRAINT request_supporters_status_valid CHECK (status IN ('active', 'withdrawn'))
);
CREATE INDEX request_supporters_active_idx ON request_supporters (request_id) INCLUDE (quantity) WHERE status = 'active';
CREATE INDEX request_supporters_user_idx ON request_supporters (user_id);

-- The moderation hook now also covers requests/offers.
ALTER TABLE content_reports DROP CONSTRAINT content_reports_entity_valid;
ALTER TABLE content_reports
  ADD CONSTRAINT content_reports_entity_valid
  CHECK (entity_type IN ('group_purchase', 'product', 'seller', 'request', 'offer'));
