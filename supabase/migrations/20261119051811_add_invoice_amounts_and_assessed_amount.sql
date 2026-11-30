/*
# Add invoice and assessed amounts

1. Purpose
- Store the submitted invoice amount at registration time.
- Store the amount approved by the assessor when the document is sent to the branch.

2. New columns on `invoices`
- `invoice_amount`: non-negative submitted amount, defaulting to zero for existing
  records so no historical invoice data is lost.
- `assessed_amount`: non-negative assessor amount, nullable until assessment is done.

3. Workflow action
- Replace the callable assessor-to-branch action with a two-argument version that
  validates the assessed amount and writes it together with the workflow transition.
- The assessed amount cannot exceed the submitted invoice amount.

4. Security
- Authenticated users retain only the existing direct status update capability.
- Direct updates to `workflow_stage`, `invoice_amount`, and `assessed_amount` are
  not granted; assessed amount and workflow transition happen together in the
  role-checked database function.
- The old one-argument workflow function is no longer executable by client roles.
*/

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS invoice_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS assessed_amount numeric;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_invoice_amount_nonnegative'
  ) THEN
    ALTER TABLE invoices ADD CONSTRAINT invoices_invoice_amount_nonnegative
      CHECK (invoice_amount >= 0);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_assessed_amount_valid'
  ) THEN
    ALTER TABLE invoices ADD CONSTRAINT invoices_assessed_amount_valid
      CHECK (assessed_amount IS NULL OR (assessed_amount >= 0 AND assessed_amount <= invoice_amount));
  END IF;
END $$;

REVOKE UPDATE ON invoices FROM authenticated;
GRANT UPDATE (status) ON invoices TO authenticated;

CREATE OR REPLACE FUNCTION send_invoice_to_branch(p_invoice_id uuid, p_assessed_amount numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice_amount numeric;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM app_users
    WHERE app_users.id = auth.uid() AND app_users.role IN ('admin', 'assessor')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_assessed_amount IS NULL OR p_assessed_amount < 0 THEN
    RAISE EXCEPTION 'Invalid assessed amount';
  END IF;

  SELECT invoice_amount INTO v_invoice_amount
  FROM invoices
  WHERE invoices.id = p_invoice_id
    AND invoices.workflow_stage = 'sent_to_assessor';

  IF v_invoice_amount IS NULL THEN
    RAISE EXCEPTION 'Invoice is not ready for branch delivery';
  END IF;

  IF p_assessed_amount > v_invoice_amount THEN
    RAISE EXCEPTION 'Assessed amount exceeds invoice amount';
  END IF;

  UPDATE invoices
  SET assessed_amount = p_assessed_amount,
      workflow_stage = 'sent_to_branch',
      updated_at = now()
  WHERE id = p_invoice_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION send_invoice_to_branch(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION send_invoice_to_branch(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION send_invoice_to_branch(uuid, numeric) TO authenticated;