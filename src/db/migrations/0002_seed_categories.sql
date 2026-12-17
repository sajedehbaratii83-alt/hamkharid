-- 0002_seed_categories.sql
-- Reference data (not fake marketplace activity): top-level categories seen in the UI references.
-- Idempotent: safe to re-run.
INSERT INTO categories (slug, name_fa, sort_order) VALUES
  ('digital',       'کالای دیجیتال',    10),
  ('home-kitchen',  'خانه و آشپزخانه',  20),
  ('home-appliances', 'لوازم خانگی',    30),
  ('fashion',       'مد و پوشاک',       40),
  ('beauty-health', 'زیبایی و سلامت',   50),
  ('sports-travel', 'ورزش و سفر',       60),
  ('audio-video',   'صوتی و تصویری',    70)
ON CONFLICT (slug) DO NOTHING;
