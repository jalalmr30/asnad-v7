/*
# Add invoice workflow stages and returned expenses

1. Purpose
- Add a durable workflow stage to each invoice so the system can distinguish the
  document's business position from its deadline status.
- Store returned expense details submitted by an assessor while sending a document
  to the branch.
- Allow a manager to approve the final completion through a server-side function.

2. New invoice column
- `invoices.workflow_stage`: one of `received`, `sent_to_assessor`,
  `sent_to_branch`, or `completed`.
- Existing invoices are initialized from their current data: completed invoices
  become completed, invoices with an assessor-send date become sent_to_assessor,
  and the rest become received.

3. New table
- `invoice_returned_expenses`
- `id`: unique returned-expense record identifier.
- `invoice_id`: related invoice.
- `patient_name`: patient name supplied for the returned expense.
- `national_id`: patient national identification number.
- `reason`: reason for returning the expense.
- `document_path`, `document_name`, `mime_type`, `size_bytes`: private uploaded proof.
- `created_by`, `created_at`: submitting assessor and timestamp.
- `manager_approved`, `approved_by`, `approved_at`: final manager review state.

4. Server-side workflow actions
- `send_invoice_to_branch(invoice_id)`: an assessor can move an invoice from
  sent_to_assessor to sent_to_branch.
- `approve_invoice_completion(invoice_id)`: an admin can approve an invoice in
  sent_to_branch, mark its returned expenses approved, and move the invoice to
  completed.

5. Security
- RLS is enabled on the new table.
- Authenticated users can read returned expenses.
- Only an assessor can insert a returned expense for an invoice currently being
  assessed, and the creator is filled from the authenticated session.
- Direct updates are not granted; manager approval is performed by a restricted
  SECURITY DEFINER function that checks the caller's role.
- Returned proof uploads are allowed only for authenticated assessors, only under
  a `returns/<invoice-id>/...` path, and only while the invoice is in assessment.
- The existing private invoice bucket is limited to approved document MIME types
  and a 10 MB maximum file size.
*/

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS workflow_stage text NOT NULL DEFAULT 'received';

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_workflow_stage_check'
  ) THEN
    ALTER TABLE invoices ADD CONSTRAINT invoices_workflow_stage_check
      CHECK (workflow_stage IN ('received', 'sent_to_assessor', 'sent_to_branch', 'completed'));
  END IF;
END $$;

UPDATE invoices
SET workflow_stage = CASE
  WHEN status = 'completed' THEN 'completed'
  WHEN sent_to_assessor_date IS NOT NULL THEN 'sent_to_assessor'
  ELSE 'received'
END
WHERE workflow_stage = 'received';

CREATE INDEX IF NOT EXISTS idx_invoices_workflow_stage ON invoices(workflow_stage);

CREATE TABLE IF NOT EXISTS invoice_returned_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  patient_name text NOT NULL,
  national_id text NOT NULL,
  reason text NOT NULL,
  document_path text NOT NULL,
  document_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL DEFAULT 0,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES app_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  manager_approved boolean NOT NULL DEFAULT false,
  approved_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  approved_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_returned_expenses_invoice ON invoice_returned_expenses(invoice_id);
CREATE INDEX IF NOT EXISTS idx_returned_expenses_pending ON invoice_returned_expenses(manager_approved);

ALTER TABLE invoice_returned_expenses ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON invoice_returned_expenses TO authenticated;

DROP POLICY IF EXISTS "read returned expenses" ON invoice_returned_expenses;
CREATE POLICY "read returned expenses" ON invoice_returned_expenses FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "assessor insert returned expenses" ON invoice_returned_expenses;
CREATE POLICY "assessor insert returned expenses" ON invoice_returned_expenses FOR INSERT
TO authenticated
WITH CHECK (
  created_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM app_users
    WHERE app_users.id = auth.uid() AND app_users.role = 'assessor'
  )
  AND EXISTS (
    SELECT 1 FROM invoices
    WHERE invoices.id = invoice_returned_expenses.invoice_id
      AND invoices.workflow_stage = 'sent_to_assessor'
  )
);

UPDATE storage.buckets
SET file_size_limit = 10485760,
    allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']::text[]
WHERE id = 'invoice-documents';

DROP POLICY IF EXISTS "assessor insert returned invoice docs" ON storage.objects;
CREATE POLICY "assessor insert returned invoice docs" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'invoice-documents'
  AND (storage.foldername(name))[1] = 'returns'
  AND EXISTS (
    SELECT 1
    FROM invoices
    JOIN app_users ON app_users.id = auth.uid()
    WHERE invoices.id::text = (storage.foldername(name))[2]
      AND invoices.workflow_stage = 'sent_to_assessor'
      AND app_users.role = 'assessor'
  )
);

CREATE OR REPLACE FUNCTION send_invoice_to_branch(p_invoice_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM app_users
    WHERE app_users.id = auth.uid() AND app_users.role IN ('admin', 'assessor')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM invoices
    WHERE invoices.id = p_invoice_id
      AND invoices.workflow_stage = 'sent_to_assessor'
  ) THEN
    RAISE EXCEPTION 'Invoice is not ready for branch delivery';
  END IF;

  UPDATE invoices
  SET workflow_stage = 'sent_to_branch', updated_at = now()
  WHERE id = p_invoice_id;
END;
$$;

CREATE OR REPLACE FUNCTION approve_invoice_completion(p_invoice_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM app_users
    WHERE app_users.id = auth.uid() AND app_users.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM invoices
    WHERE invoices.id = p_invoice_id
      AND invoices.workflow_stage = 'sent_to_branch'
  ) THEN
    RAISE EXCEPTION 'Invoice is not awaiting final approval';
  END IF;

  UPDATE invoice_returned_expenses
  SET manager_approved = true,
      approved_by = auth.uid(),
      approved_at = now()
  WHERE invoice_id = p_invoice_id
    AND manager_approved = false;

  UPDATE invoices
  SET workflow_stage = 'completed',
      status = 'completed',
      updated_at = now()
  WHERE id = p_invoice_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION send_invoice_to_branch(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION send_invoice_to_branch(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION approve_invoice_completion(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approve_invoice_completion(uuid) TO authenticated;