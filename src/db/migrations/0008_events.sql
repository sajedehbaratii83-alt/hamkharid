-- 0008_events.sql
-- Minimal product analytics: WHAT happened and to WHICH item. No IP, no phone, no user agent, no free text.
CREATE TABLE events (
  id          bigserial PRIMARY KEY,
  name        text NOT NULL,
  user_id     uuid REFERENCES users (id) ON DELETE SET NULL,
  entity_type text,
  entity_id   uuid,
  channel     text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT events_name_valid CHECK (name IN ('view_group_buy', 'view_request', 'share_click', 'copy_link_click', 'join_click', 'search_used')),
  CONSTRAINT events_entity_valid CHECK (entity_type IS NULL OR entity_type IN ('group_purchase', 'request')),
  CONSTRAINT events_channel_valid CHECK (channel IS NULL OR channel IN ('native', 'copy', 'sms', 'telegram', 'whatsapp')),
  CONSTRAINT events_entity_pair CHECK ((entity_type IS NULL) = (entity_id IS NULL))
);
CREATE INDEX events_created_idx ON events (created_at DESC);
CREATE INDEX events_name_created_idx ON events (name, created_at DESC);
