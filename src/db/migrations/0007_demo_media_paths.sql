-- 0007_demo_media_paths.sql
-- Product images must be https URLs (seller uploads), PLUS a strict allow-list of local demo pictures
-- shipped in /public/demo (e.g. "/demo/kettle.jpg"). Nothing else (no other path, no javascript:, no //host).
ALTER TABLE product_media DROP CONSTRAINT product_media_url_https;
ALTER TABLE product_media ADD CONSTRAINT product_media_url_valid CHECK (
  char_length(url) <= 2048 AND (url ~ '^https://' OR url ~ '^/demo/[a-z0-9-]+\.jpg$')
);
