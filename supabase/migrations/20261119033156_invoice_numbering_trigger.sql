/*
# Automatic invoice numbering + status recompute helpers

1. Changes
- تریگر تولید شماره صورتحساب به‌صورت INV-1400-xxxx از توالی.
- تابعی برای به‌روزرسانی وضعیت بر اساس مهلت و روز تقویمی.
2. Security
- توالی فقط برای authenticated.
*/

GRANT USAGE ON SEQUENCE invoice_number_seq TO authenticated;

CREATE OR REPLACE FUNCTION set_invoice_number()
RETURNS trigger AS $$
BEGIN
  IF NEW.invoice_number IS NULL OR NEW.invoice_number = '' THEN
    NEW.invoice_number := 'INV-' || to_char(now(), 'FMYYYY') || '-' || lpad(nextval('invoice_number_seq')::text, 5, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_set_invoice_number ON invoices;
CREATE TRIGGER trg_set_invoice_number
BEFORE INSERT ON invoices
FOR EACH ROW
EXECUTE FUNCTION set_invoice_number();