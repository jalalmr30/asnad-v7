/*
# Add paramedical center type

1. Changes
- ستون `center_type` به invoices: نوع مرکز برای اسناد پاراکیلینیکی
  (imaging / pharmacy / physiotherapy / office / dental / optics / laboratory).
2. Security
- بدون تغییر در سیاست‌ها.
*/

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS center_type text;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_center_type_check'
  ) THEN
    ALTER TABLE invoices ADD CONSTRAINT invoices_center_type_check
      CHECK (center_type IN ('imaging','pharmacy','physiotherapy','office','dental','optics','laboratory'));
  END IF;
END $$;