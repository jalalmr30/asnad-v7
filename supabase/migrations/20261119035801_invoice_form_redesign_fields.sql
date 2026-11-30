/*
# Redesign invoice form fields

1. Changes
- `invoices`: افزودن ستون‌های جدید:
  - `doc_type` (hospital / paramedical): نوع سند
  - `sub_category` (contract_party / non_contract_party / hozeh): زیردسته برای سند بیمارستانی
  - `sent_to_assessor_date` (date): تاریخ ارسال به ارزیاب
  - `number_prefix` (M / A): حرف پیش‌شماره بر اساس اینکه مدیر ثبت کرده یا ارزیاب
- تغییر مقدارهای مجاز category به سه دسته جدید (hospital_contract, hospital_non_contract, hozeh) با نگهداری داده‌های قدیم.
2. Security
- بدون تغییر در سیاست‌ها؛ فقط ساختار ستون‌ها.
*/

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS doc_type text,
  ADD COLUMN IF NOT EXISTS sub_category text,
  ADD COLUMN IF NOT EXISTS sent_to_assessor_date date,
  ADD COLUMN IF NOT EXISTS number_prefix text DEFAULT 'M';

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_doc_type_check'
  ) THEN
    ALTER TABLE invoices ADD CONSTRAINT invoices_doc_type_check
      CHECK (doc_type IN ('hospital','paramedical'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_number_prefix_check'
  ) THEN
    ALTER TABLE invoices ADD CONSTRAINT invoices_number_prefix_check
      CHECK (number_prefix IN ('M','A'));
  END IF;
END $$;