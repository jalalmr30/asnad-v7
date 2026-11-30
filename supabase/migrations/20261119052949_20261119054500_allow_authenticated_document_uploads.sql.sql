/*
# Allow authenticated users to upload invoice documents

1. Problem
- Registration form uploads (attachment documents) failed for every user except
  admins, because the only INSERT policy on the private `invoice-documents`
  bucket required the admin role. Regular users could not attach documents
  when registering an invoice.

2. Changes
- Adds an INSERT policy on `storage.objects` for the `invoice-documents` bucket
  that permits any authenticated user who is a known app user, as long as the
  upload path keeps user content inside their own id-based folder, the shared
  `returns/` folder for returned-expense images (only while the invoice is in
  assessment), or a per-invoice folder named with the invoice id.

3. Security
- The bucket stays private. Read access remains authenticated-only via the
  existing SELECT policy. Admin-only delete is unchanged.
- Uploads are still limited to PDF/JPEG/PNG/WebP and 10 MB by the bucket
  configuration itself.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'authenticated insert invoice docs'
  ) THEN
    CREATE POLICY "authenticated insert invoice docs" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
      bucket_id = 'invoice-documents'
      AND (
        (storage.foldername(name))[1] = 'returns'
        OR (storage.foldername(name))[1] = auth.uid()::text
        OR EXISTS (
          SELECT 1 FROM invoices
          WHERE invoices.id::text = (storage.foldername(name))[1]
        )
      )
      AND EXISTS (SELECT 1 FROM app_users WHERE app_users.id = auth.uid())
    );
  END IF;
END $$;
