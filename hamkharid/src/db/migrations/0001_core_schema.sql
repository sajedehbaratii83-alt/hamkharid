-- 0001_core_schema.sql
-- Phase 2: users, roles, OTP challenges, sessions, rate limits, profiles, categories, audit log.
-- Conventions: uuid primary keys, timestamptz (UTC), TEXT + CHECK instead of enum types
-- (easier to evolve), money columns (later phases) are integer toman.
-- Requires PostgreSQL 13+ (gen_random_uuid is built in).

CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164        text NOT NULL,
  display_name      text,
  status            text NOT NULL DEFAULT 'active',
  phone_verified_at timestamptz,
  last_login_at     timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_phone_unique UNIQUE (phone_e164),
  CONSTRAINT users_phone_format CHECK (phone_e164 ~ '^\+989[0-9]{9}$'),
  CONSTRAINT users_status_valid CHECK (status IN ('active', 'suspended', 'deleted')),
  CONSTRAINT users_display_name_len CHECK (display_name IS NULL OR char_length(display_name) BETWEEN 2 AND 60)
);

CREATE TABLE user_roles (
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role       text NOT NULL,
  granted_by uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role),
  CONSTRAINT user_roles_role_valid CHECK (role IN ('buyer', 'seller', 'moderator', 'support', 'admin', 'super_admin'))
);

-- One row per code we send. Only an HMAC of the code is stored, never the code.
CREATE TABLE auth_challenges (
  id           uuid PRIMARY KEY,
  phone_e164   text NOT NULL,
  code_hash    text NOT NULL,
  attempts     integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  expires_at   timestamptz NOT NULL,
  consumed_at  timestamptz,
  ip_hash      text,
  created_at   timestamptz NOT NULL,
  CONSTRAINT auth_challenges_attempts_valid CHECK (attempts >= 0 AND max_attempts > 0)
);
CREATE INDEX auth_challenges_phone_created_idx ON auth_challenges (phone_e164, created_at DESC);
CREATE INDEX auth_challenges_expires_idx ON auth_challenges (expires_at);

-- Only the SHA-256 of the session token is stored; the raw token lives only in the browser cookie.
CREATE TABLE sessions (
  id                  uuid PRIMARY KEY,
  user_id             uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash          text NOT NULL,
  created_at          timestamptz NOT NULL,
  last_seen_at        timestamptz NOT NULL,
  idle_expires_at     timestamptz NOT NULL,
  absolute_expires_at timestamptz NOT NULL,
  revoked_at          timestamptz,
  revoked_reason      text,
  ip_hash             text,
  user_agent          text,
  CONSTRAINT sessions_token_hash_unique UNIQUE (token_hash)
);
CREATE INDEX sessions_user_active_idx ON sessions (user_id) WHERE revoked_at IS NULL;
CREATE INDEX sessions_absolute_expires_idx ON sessions (absolute_expires_at);

-- Fixed-window counters for rate limiting. Keys are hashed identifiers, never raw phones/IPs.
CREATE TABLE rate_limits (
  key          text NOT NULL,
  window_start timestamptz NOT NULL,
  count        integer NOT NULL,
  PRIMARY KEY (key, window_start)
);
CREATE INDEX rate_limits_window_idx ON rate_limits (window_start);

CREATE TABLE buyer_profiles (
  user_id      uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  default_city text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE seller_profiles (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  store_name          text NOT NULL,
  slug                text NOT NULL,
  description         text,
  city                text,
  verification_status text NOT NULL DEFAULT 'unverified',
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT seller_profiles_user_unique UNIQUE (user_id),
  CONSTRAINT seller_profiles_slug_unique UNIQUE (slug),
  CONSTRAINT seller_profiles_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT seller_profiles_name_len CHECK (char_length(store_name) BETWEEN 2 AND 80),
  CONSTRAINT seller_profiles_status_valid CHECK (
    verification_status IN ('unverified', 'pending', 'verified', 'rejected', 'suspended')
  )
);

CREATE TABLE seller_verifications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_profile_id uuid NOT NULL REFERENCES seller_profiles (id) ON DELETE CASCADE,
  status            text NOT NULL DEFAULT 'pending',
  submitted_at      timestamptz NOT NULL DEFAULT now(),
  reviewed_by       uuid REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at       timestamptz,
  notes             text,
  CONSTRAINT seller_verifications_status_valid CHECK (status IN ('pending', 'approved', 'rejected'))
);
CREATE INDEX seller_verifications_seller_idx ON seller_verifications (seller_profile_id);

CREATE TABLE categories (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug       text NOT NULL,
  name_fa    text NOT NULL,
  parent_id  uuid REFERENCES categories (id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0,
  is_active  boolean NOT NULL DEFAULT true,
  CONSTRAINT categories_slug_unique UNIQUE (slug),
  CONSTRAINT categories_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

-- Append-only record of sensitive actions. Never store OTPs, tokens or raw phone numbers here.
CREATE TABLE audit_logs (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  actor_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  action        text NOT NULL,
  entity_type   text,
  entity_id     text,
  ip_hash       text,
  metadata      jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_logs_occurred_idx ON audit_logs (occurred_at DESC);
CREATE INDEX audit_logs_actor_idx ON audit_logs (actor_user_id, occurred_at DESC);
CREATE INDEX audit_logs_action_idx ON audit_logs (action, occurred_at DESC);
