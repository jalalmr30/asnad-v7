/*
# Restrict returned-expense table grants

1. Purpose
- Remove default Data API privileges that are broader than the returned-expense
  workflow requires.

2. Changes
- `invoice_returned_expenses`: anonymous users receive no table privileges.
- Authenticated users can only read rows and insert the user-entered returned
  expense fields.
- Direct UPDATE and DELETE are removed so approval remains inside the protected
  manager-only database function.

3. Security
- Row-level policies remain unchanged.
- `created_by`, approval fields, and timestamps are not client-writable.
*/

REVOKE ALL ON invoice_returned_expenses FROM anon, authenticated;
GRANT SELECT ON invoice_returned_expenses TO authenticated;
GRANT INSERT (
  invoice_id,
  patient_name,
  national_id,
  reason,
  document_path,
  document_name,
  mime_type,
  size_bytes
) ON invoice_returned_expenses TO authenticated;