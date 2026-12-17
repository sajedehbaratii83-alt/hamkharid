-- 0005_orders_payments.sql
-- Phase 5: orders, payment attempts, webhook events (idempotency), refunds, shipments, order history.
-- Money = integer toman (currency 'IRT'). Never floats. No card data is ever stored.
-- Business rules (payment timing, price rule, cancellation window...) live in the PaymentPolicy
-- configuration, NOT in this schema, because they still need the owner's approval.

CREATE TABLE orders (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_code        text NOT NULL,
  type               text NOT NULL,
  buyer_user_id      uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  seller_profile_id  uuid NOT NULL REFERENCES seller_profiles (id) ON DELETE RESTRICT,
  group_purchase_id  uuid REFERENCES group_purchases (id) ON DELETE RESTRICT,
  request_id         uuid REFERENCES buyer_requests (id) ON DELETE RESTRICT,
  offer_id           uuid REFERENCES seller_offers (id) ON DELETE RESTRICT,
  -- Snapshot of what was bought (one product per order), so later edits never change history.
  item_title         text NOT NULL,
  unit_price_toman   integer NOT NULL,
  quantity           integer NOT NULL,
  subtotal_toman     integer NOT NULL,
  shipping_fee_toman integer NOT NULL,
  total_toman        integer NOT NULL,
  -- Shipping address (personal data: shown to the seller only after payment).
  ship_recipient     text NOT NULL,
  ship_phone         text NOT NULL,
  ship_city          text NOT NULL,
  ship_address       text NOT NULL,
  ship_postal_code   text NOT NULL,
  status             text NOT NULL DEFAULT 'pending_payment',
  payment_expires_at timestamptz,
  idempotency_key    text NOT NULL,
  cancelled_by       text,
  cancel_reason      text,
  paid_at            timestamptz,
  shipped_at         timestamptz,
  delivered_at       timestamptz,
  completed_at       timestamptz,
  cancelled_at       timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_public_code_unique UNIQUE (public_code),
  CONSTRAINT orders_idempotency_unique UNIQUE (buyer_user_id, idempotency_key),
  CONSTRAINT orders_type_valid CHECK (type IN ('group_buy', 'rfq')),
  CONSTRAINT orders_source_consistent CHECK (
    (type = 'group_buy' AND group_purchase_id IS NOT NULL AND offer_id IS NULL AND request_id IS NULL)
    OR (type = 'rfq' AND offer_id IS NOT NULL AND request_id IS NOT NULL AND group_purchase_id IS NULL)
  ),
  CONSTRAINT orders_status_valid CHECK (status IN (
    'pending_payment', 'awaiting_group', 'paid', 'processing', 'shipped', 'delivered',
    'completed', 'cancelled', 'refund_pending', 'refunded', 'expired'
  )),
  CONSTRAINT orders_amounts_valid CHECK (
    unit_price_toman BETWEEN 1 AND 2000000000
    AND quantity BETWEEN 1 AND 100000
    AND shipping_fee_toman BETWEEN 0 AND 2000000000
    AND subtotal_toman = unit_price_toman::bigint * quantity
    AND total_toman = subtotal_toman::bigint + shipping_fee_toman
    AND total_toman BETWEEN 1 AND 2147483647
  ),
  CONSTRAINT orders_postal_code_format CHECK (ship_postal_code ~ '^[0-9]{10}$'),
  CONSTRAINT orders_phone_format CHECK (ship_phone ~ '^\+989[0-9]{9}$')
);
-- At most one live order per buyer per group buy / per selected offer.
CREATE UNIQUE INDEX orders_one_live_per_group_buyer
  ON orders (buyer_user_id, group_purchase_id)
  WHERE group_purchase_id IS NOT NULL AND status NOT IN ('cancelled', 'expired', 'refunded');
CREATE UNIQUE INDEX orders_one_live_per_offer
  ON orders (offer_id)
  WHERE offer_id IS NOT NULL AND status NOT IN ('cancelled', 'expired', 'refunded');
CREATE INDEX orders_buyer_idx ON orders (buyer_user_id, created_at DESC);
CREATE INDEX orders_seller_idx ON orders (seller_profile_id, created_at DESC);
CREATE INDEX orders_group_idx ON orders (group_purchase_id) WHERE group_purchase_id IS NOT NULL;
CREATE INDEX orders_pending_expiry_idx ON orders (payment_expires_at) WHERE status = 'pending_payment';

CREATE TABLE payments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        uuid NOT NULL REFERENCES orders (id) ON DELETE RESTRICT,
  provider        text NOT NULL,
  provider_ref    text,
  amount_toman    integer NOT NULL,
  currency        text NOT NULL DEFAULT 'IRT',
  status          text NOT NULL DEFAULT 'initiated',
  failure_reason  text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  verified_at     timestamptz,
  CONSTRAINT payments_amount_valid CHECK (amount_toman BETWEEN 1 AND 2147483647),
  CONSTRAINT payments_currency_valid CHECK (currency = 'IRT'),
  CONSTRAINT payments_status_valid CHECK (status IN ('initiated', 'verified', 'failed', 'cancelled', 'duplicate')),
  CONSTRAINT payments_provider_ref_unique UNIQUE (provider, provider_ref)
);
-- Duplicate-charge guard: an order can have only ONE verified payment.
CREATE UNIQUE INDEX payments_one_verified_per_order ON payments (order_id) WHERE status = 'verified';
CREATE INDEX payments_order_idx ON payments (order_id, created_at DESC);

-- One row per provider event ever received. The UNIQUE key makes webhook processing idempotent.
CREATE TABLE payment_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider    text NOT NULL,
  event_id    text NOT NULL,
  payment_id  uuid REFERENCES payments (id) ON DELETE SET NULL,
  outcome     text NOT NULL DEFAULT 'received',
  received_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_events_unique UNIQUE (provider, event_id)
);

CREATE TABLE refunds (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        uuid NOT NULL REFERENCES orders (id) ON DELETE RESTRICT,
  payment_id      uuid NOT NULL REFERENCES payments (id) ON DELETE RESTRICT,
  amount_toman    integer NOT NULL,
  reason          text NOT NULL,
  status          text NOT NULL DEFAULT 'pending',
  provider_ref    text,
  failure_reason  text,
  attempts        integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT refunds_amount_valid CHECK (amount_toman BETWEEN 1 AND 2147483647),
  CONSTRAINT refunds_reason_valid CHECK (reason IN (
    'buyer_cancel', 'group_failed', 'price_adjustment', 'duplicate_payment', 'late_payment', 'admin'
  )),
  CONSTRAINT refunds_status_valid CHECK (status IN ('pending', 'succeeded', 'failed')),
  -- A payment is refunded at most once per reason (retries reuse the same row).
  CONSTRAINT refunds_once_per_reason UNIQUE (payment_id, reason)
);
CREATE INDEX refunds_pending_idx ON refunds (created_at) WHERE status = 'pending';
CREATE INDEX refunds_order_idx ON refunds (order_id);

CREATE TABLE shipments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id      uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  carrier       text NOT NULL,
  tracking_code text NOT NULL,
  note          text,
  shipped_at    timestamptz NOT NULL,
  delivered_at  timestamptz,
  CONSTRAINT shipments_one_per_order UNIQUE (order_id),
  CONSTRAINT shipments_carrier_len CHECK (char_length(carrier) BETWEEN 2 AND 60),
  CONSTRAINT shipments_tracking_len CHECK (char_length(tracking_code) BETWEEN 3 AND 60),
  CONSTRAINT shipments_note_len CHECK (note IS NULL OR char_length(note) <= 300)
);

-- Append-only status history of every order.
CREATE TABLE order_events (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id     uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  occurred_at  timestamptz NOT NULL,
  actor_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  actor_role   text NOT NULL,
  from_status  text,
  to_status    text NOT NULL,
  note         text
);
CREATE INDEX order_events_order_idx ON order_events (order_id, id);

-- Development-only fake gateway (used by the TestPaymentProvider). It is never used in production:
-- the application refuses to create the test provider there.
CREATE TABLE test_gateway_transactions (
  ref          text PRIMARY KEY,
  payment_id   uuid NOT NULL,
  amount_toman integer NOT NULL,
  currency     text NOT NULL DEFAULT 'IRT',
  status       text NOT NULL DEFAULT 'created',
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT test_gateway_status_valid CHECK (status IN ('created', 'succeeded', 'failed'))
);

CREATE TABLE test_gateway_refunds (
  refund_id    text PRIMARY KEY,
  ref          text NOT NULL REFERENCES test_gateway_transactions (ref),
  amount_toman integer NOT NULL,
  CONSTRAINT test_gateway_refund_amount CHECK (amount_toman > 0)
);
