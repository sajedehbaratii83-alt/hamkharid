-- 0006_dashboards_admin.sql
-- Phase 6: in-app notifications, seller onboarding details, support tickets, moderation extras.
-- No money columns are added. Nothing here changes an existing order/payment rule.

-- ---------------------------------------------------------------- notifications (in-app only)
CREATE TABLE notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind       text NOT NULL,
  -- Values for the Persian template of this kind (e.g. {"item": "..."}). Never secrets, never phone numbers.
  params     jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Internal path only ("/account/orders/..."). The CHECK makes an open redirect impossible.
  link       text,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at    timestamptz,
  CONSTRAINT notifications_kind_valid CHECK (kind IN (
    'seller_submitted', 'seller_verified', 'seller_rejected', 'seller_suspended', 'seller_reinstated',
    'offer_received', 'offer_selected', 'offer_unselected',
    'order_processing', 'order_shipped', 'order_delivered', 'order_cancelled',
    'ticket_updated', 'content_removed'
  )),
  CONSTRAINT notifications_params_object CHECK (jsonb_typeof(params) = 'object'),
  CONSTRAINT notifications_link_internal CHECK (
    link IS NULL OR (link ~ '^/[A-Za-z0-9]' AND char_length(link) <= 300 AND link !~ '[[:space:]]')
  )
);
CREATE INDEX notifications_user_created_idx ON notifications (user_id, created_at DESC, id DESC);
CREATE INDEX notifications_user_unread_idx ON notifications (user_id) WHERE read_at IS NULL;

-- ---------------------------------------------------------------- seller onboarding
ALTER TABLE seller_profiles
  ADD COLUMN service_regions text,
  ADD CONSTRAINT seller_profiles_regions_len CHECK (service_regions IS NULL OR char_length(service_regions) <= 200),
  ADD CONSTRAINT seller_profiles_description_len CHECK (description IS NULL OR char_length(description) <= 500);

-- What the seller declared when asking for verification (kept minimal on purpose: no ID scans, no bank data).
ALTER TABLE seller_verifications
  ADD COLUMN legal_name     text,
  ADD COLUMN business_type  text,
  ADD COLUMN license_number text,
  ADD CONSTRAINT seller_verifications_business_type_valid CHECK (business_type IS NULL OR business_type IN ('individual', 'company')),
  ADD CONSTRAINT seller_verifications_legal_name_len CHECK (legal_name IS NULL OR char_length(legal_name) BETWEEN 3 AND 80),
  ADD CONSTRAINT seller_verifications_license_len CHECK (license_number IS NULL OR char_length(license_number) BETWEEN 3 AND 30),
  ADD CONSTRAINT seller_verifications_notes_len CHECK (notes IS NULL OR char_length(notes) <= 1000);
-- A seller can have only one open (pending) request at a time.
CREATE UNIQUE INDEX seller_verifications_one_pending ON seller_verifications (seller_profile_id) WHERE status = 'pending';

-- ---------------------------------------------------------------- moderation extras
ALTER TABLE content_reports
  ADD COLUMN resolution_note text,
  ADD CONSTRAINT content_reports_note_len CHECK (resolution_note IS NULL OR char_length(resolution_note) <= 1000);
-- One live report per user per item (stops report spam; they can report again after it is closed).
CREATE UNIQUE INDEX content_reports_one_live_per_user
  ON content_reports (reporter_user_id, entity_type, entity_id)
  WHERE status IN ('open', 'reviewing') AND reporter_user_id IS NOT NULL;

-- ---------------------------------------------------------------- support tickets / order problems
-- Phase 6 handles tickets only. Disputes about money (returns, partial refunds) are NOT decided here (Q18).
CREATE TABLE support_tickets (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  order_id        uuid REFERENCES orders (id) ON DELETE SET NULL,
  category        text NOT NULL,
  subject         text NOT NULL,
  body            text NOT NULL,
  status          text NOT NULL DEFAULT 'open',
  handled_by      uuid REFERENCES users (id) ON DELETE SET NULL,
  resolution_note text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT support_tickets_category_valid CHECK (category IN ('order', 'payment', 'seller', 'account', 'other')),
  CONSTRAINT support_tickets_status_valid CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  CONSTRAINT support_tickets_subject_len CHECK (char_length(subject) BETWEEN 3 AND 120),
  CONSTRAINT support_tickets_body_len CHECK (char_length(body) BETWEEN 10 AND 2000),
  CONSTRAINT support_tickets_note_len CHECK (resolution_note IS NULL OR char_length(resolution_note) <= 1000)
);
CREATE INDEX support_tickets_user_idx ON support_tickets (user_id, created_at DESC);
CREATE INDEX support_tickets_status_idx ON support_tickets (status, created_at) WHERE status IN ('open', 'in_progress');
