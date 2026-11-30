/*
# Create private storage bucket for invoice documents

1. Changes
- ساخت باکت خصوصی invoice-documents برای نگهداری دائمی PDF و تصاویر.
- سیاست‌های دسترسی: خواندن برای همه کاربران واردشده، بارگذاری/حذف فقط مدیر.
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('invoice-documents', 'invoice-documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "auth read invoice docs" ON storage.objects;
CREATE POLICY "auth read invoice docs" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'invoice-documents');

DROP POLICY IF EXISTS "admin insert invoice docs" ON storage.objects;
CREATE POLICY "admin insert invoice docs" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'invoice-documents'
  AND EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);

DROP POLICY IF EXISTS "admin delete invoice docs" ON storage.objects;
CREATE POLICY "admin delete invoice docs" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'invoice-documents'
  AND EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);

DROP POLICY IF EXISTS "admin update invoice docs" ON storage.objects;
CREATE POLICY "admin update invoice docs" ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'invoice-documents'
  AND EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid() AND app_users.role = 'admin')
);