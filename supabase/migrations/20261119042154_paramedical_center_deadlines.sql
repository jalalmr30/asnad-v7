/*
# Per-center-type deadline for paramedical

1. Changes
- ستون `center_type` به deadline_settings: برای تعریف مهلت جداگانه هر نوع مرکز پاراکیلینیکی.
- ردیف‌های مهلت برای هفت نوع مرکز پاراکیلینیکی ایجاد می‌شود (پیش‌فرض ۳۰ روز).
- قید یکتایی بر اساس (category, center_type) بازنویسی می‌شود.
*/

ALTER TABLE deadline_settings ADD COLUMN IF NOT EXISTS center_type text;

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'deadline_settings_category_key'
  ) THEN
    ALTER TABLE deadline_settings DROP CONSTRAINT deadline_settings_category_key;
  END IF;
END $$;

ALTER TABLE deadline_settings
  ADD CONSTRAINT deadline_settings_category_center_key
  UNIQUE (category, center_type);

INSERT INTO deadline_settings (category, center_type, days) VALUES
  ('paramedical', 'imaging', 30),
  ('paramedical', 'pharmacy', 30),
  ('paramedical', 'physiotherapy', 30),
  ('paramedical', 'office', 30),
  ('paramedical', 'dental', 30),
  ('paramedical', 'optics', 30),
  ('paramedical', 'laboratory', 30)
ON CONFLICT (category, center_type) DO NOTHING;