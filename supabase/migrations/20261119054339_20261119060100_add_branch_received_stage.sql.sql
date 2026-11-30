/*
# Add branch confirmation step to invoice workflow

1. Problem
- The manager's final approval (تأیید نهایی) happened immediately after the
  assessor sent the document to the branch. The user wants an intermediate
  confirmation that the branch actually received the document.

2. Changes to `invoices`
- `workflow_stage` CHECK constraint gains a new stage: 'branch_received'
  (تأیید دریافت شعبه). Full set is now:
  received / sent_to_assessor / sent_to_branch / branch_received / completed.
- New column `branch_received_at timestamptz` records when the manager
  confirmed branch receipt.
- New column `branch_confirmed_by uuid` references auth.users.

3. Changes to functions
- New SECURITY DEFINER function `confirm_branch_receipt(p_invoice_id uuid)`:
  caller must be an admin; invoice must be in 'sent_to_branch'; sets stage to
  'branch_received' and stamps branch_received_at / branch_confirmed_by.
- `approve_invoice_completion` is recreated to require the new
  'branch_received' stage instead of 'sent_to_branch'.

4. Security
- Both functions are SECURITY DEFINER with a pinned search_path, derive the
  caller from auth.uid(), revoke EXECUTE from PUBLIC/anon and grant it to
  authenticated only. No new table-level grants needed (the stage transition
  happens inside the definer functions).
*/

-- 1. widen the workflow_stage CHECK and add the new columns
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_workflow_stage_check;
ALTER TABLE invoices
  ADD CONSTRAINT invoices_workflow_stage_check CHECK (workflow_stage IN ('received','sent_to_assessor','sent_to_branch','branch_received','completed')),
  ADD COLUMN IF NOT EXISTS branch_received_at timestamptz,
  ADD COLUMN IF NOT EXISTS branch_confirmed_by uuid;

-- 2. move invoices already awaiting final approval into the new stage so the
--    manager flow keeps working
UPDATE invoices SET workflow_stage = 'branch_received' WHERE workflow_stage = 'sent_to_branch';

-- 3. new function: manager confirms branch receipt
CREATE OR REPLACE FUNCTION confirm_branch_receipt(p_invoice_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_role text;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE id = auth.uid();
  IF v_role IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  UPDATE invoices
  SET workflow_stage = 'branch_received',
      branch_received_at = now(),
      branch_confirmed_by = auth.uid(),
      updated_at = now()
  WHERE id = p_invoice_id AND workflow_stage = 'sent_to_branch';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice is not waiting for branch confirmation';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION confirm_branch_receipt(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION confirm_branch_receipt(uuid) TO authenticated;

-- 4. final approval now requires branch receipt confirmation first
CREATE OR REPLACE FUNCTION approve_invoice_completion(p_invoice_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_role text;
BEGIN
  SELECT role INTO v_role FROM app_users WHERE id = auth.uid();
  IF v_role IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  UPDATE invoices
  SET workflow_stage = 'completed',
      status = 'completed',
      updated_at = now()
  WHERE id = p_invoice_id AND workflow_stage = 'branch_received';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice has not been confirmed as received by the branch';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION approve_invoice_completion(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION approve_invoice_completion(uuid) TO authenticated;
