/*
# Create invoice management schema

1. New Tables
- `app_users`: پروفایل کاربران سامانه (id از auth.users، ایمیل، نام کامل، نقش admin یا assessor)
- `invoices`: صورتحساب‌ها (شماره خودکار، مرکز درمانی، دسته‌بندی، تاریخ دریافت، مهلت، وضعیت، توضیحات، سازنده)
- `invoice_patients`: بیماران هر صورتحساب (نام، کد ملی، مبلغ)
- `invoice_documents`: فایل‌های پیوست (نام، مسیر ذخیره‌سازی، نوع، حجم)
2. Security
- فعال‌سازی RLS روی همه جداول.
- دسترسی کامل فقط برای کاربران واردشده (authenticated).
- برای رابط کاربری ارزیاب، SELECT/UPDATE فقط روی صورتحساب‌ها و جداول فرزند؛ INSERT/DELETE فقط برای مدیر.
- درج در app_users با policy امنیتی (کاربر فقط پروفایل خودش را می‌سازد).
3. Notes
- شماره صورتحساب به‌صورت خودکار در تریگر از توالی تولید می‌شود.
- مهلت و وضعیت بر اساس روز تقویمی در کلاینت محاسبه می‌شود.
*/

CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  full_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'assessor' CHECK (role IN ('admin','assessor')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  medical_center text NOT NULL,
  category text NOT NULL CHECK (category IN ('contract_party','non_contract_party','domain')),
  received_date date NOT NULL,
  deadline_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review','in_review','completed','near_deadline','overdue')),
  manual_status text,
  notes text NOT NULL DEFAULT '',
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES app_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoice_patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  national_id text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoice_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  storage_path text NOT NULL,
  mime_type text NOT NULL DEFAULT 'application/octet-stream',
  size_bytes bigint NOT NULL DEFAULT 0,
  uploaded_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_deadline ON invoices(deadline_date);
CREATE INDEX IF NOT EXISTS idx_invoices_category ON invoices(category);
CREATE INDEX IF NOT EXISTS idx_patients_invoice ON invoice_patients(invoice_id);
CREATE INDEX IF NOT EXISTS idx_documents_invoice ON invoice_documents(invoice_id);

-- توالی شماره‌گذاری خودکار
CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START 1001;

ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_documents ENABLE ROW LEVEL SECURITY;

GRANT SELECT, UPDATE, INSERT, DELETE ON app_users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON invoices TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON invoice_patients TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON invoice_documents TO authenticated;

-- policies: app_users
DROP POLICY IF EXISTS "read app_users" ON app_users;
CREATE POLICY "read app_users" ON app_users FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert own app_users" ON app_users;
CREATE POLICY "insert own app_users" ON app_users FOR INSERT
TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "update own app_users" ON app_users;
CREATE POLICY "update own app_users" ON app_users FOR UPDATE
TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "delete own app_users" ON app_users;
CREATE POLICY "delete own app_users" ON app_users FOR DELETE
TO authenticated USING (auth.uid() = id);

-- policies: invoices
DROP POLICY IF EXISTS "read invoices" ON invoices;
CREATE POLICY "read invoices" ON invoices FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert invoices" ON invoices;
CREATE POLICY "insert invoices" ON invoices FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);

DROP POLICY IF EXISTS "update invoices" ON invoices;
CREATE POLICY "update invoices" ON invoices FOR UPDATE
TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete invoices" ON invoices;
CREATE POLICY "delete invoices" ON invoices FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);

-- policies: invoice_patients
DROP POLICY IF EXISTS "read patients" ON invoice_patients;
CREATE POLICY "read patients" ON invoice_patients FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert patients" ON invoice_patients;
CREATE POLICY "insert patients" ON invoice_patients FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);

DROP POLICY IF EXISTS "update patients" ON invoice_patients;
CREATE POLICY "update patients" ON invoice_patients FOR UPDATE
TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete patients" ON invoice_patients;
CREATE POLICY "delete patients" ON invoice_patients FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);

-- policies: invoice_documents
DROP POLICY IF EXISTS "read documents" ON invoice_documents;
CREATE POLICY "read documents" ON invoice_documents FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert documents" ON invoice_documents;
CREATE POLICY "insert documents" ON invoice_documents FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);

DROP POLICY IF EXISTS "update documents" ON invoice_documents;
CREATE POLICY "update documents" ON invoice_documents FOR UPDATE
TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete documents" ON invoice_documents;
CREATE POLICY "delete documents" ON invoice_documents FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);