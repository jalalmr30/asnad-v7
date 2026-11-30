/*
# Deadline settings per category (admin-managed)

1. New Table
- `deadline_settings`: مهلت ارزیابی (روز) برای هر دسته سند:
  - category: hospital_contract / hospital_non_contract / domain / paramedical
  - days: تعداد روز مهلت از زمان تحویل/دریافت صورتحساب
2. Changes to `invoices`
- `assessment_deadline_days`: مهلت ثبت‌شده روی هر سند هنگام ثبت
3. Security
- RLS فعال؛ خواندن برای همه کاربران واردشده، نوشتن فقط مدیر.
*/

CREATE TABLE IF NOT EXISTS deadline_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL UNIQUE CHECK (category IN ('hospital_contract','hospital_non_contract','domain','paramedical')),
  days integer NOT NULL CHECK (days > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO deadline_settings (category, days) VALUES
  ('hospital_contract', 30),
  ('hospital_non_contract', 30),
  ('domain', 30),
  ('paramedical', 30)
ON CONFLICT (category) DO NOTHING;

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS assessment_deadline_days integer;

ALTER TABLE deadline_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON deadline_settings TO authenticated;
GRANT INSERT, UPDATE, DELETE ON deadline_settings TO authenticated;

DROP POLICY IF EXISTS "read deadline settings" ON deadline_settings;
CREATE POLICY "read deadline settings" ON deadline_settings FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "admin write deadline settings" ON deadline_settings;
CREATE POLICY "admin write deadline settings" ON deadline_settings FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);

DROP POLICY IF EXISTS "admin update deadline settings" ON deadline_settings;
CREATE POLICY "admin update deadline settings" ON deadline_settings FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
)
WITH CHECK (
  EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);

DROP POLICY IF EXISTS "admin delete deadline settings" ON deadline_settings;
CREATE POLICY "admin delete deadline settings" ON deadline_settings FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);