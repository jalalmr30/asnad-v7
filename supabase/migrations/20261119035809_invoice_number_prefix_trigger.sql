/*
# Invoice numbering with M/A prefix

1. Changes
- تریگر شماره‌گذاری حالا از ستون number_prefix استفاده می‌کند: M133 (ثبت مدیر) یا A134 (ثبت ارزیاب).
- شماره‌ها پیوسته و بر اساس توالی مشترک تولید می‌شوند.
*/

CREATE OR REPLACE FUNCTION set_invoice_number()
RETURNS trigger AS $$
BEGIN
  IF NEW.invoice_number IS NULL OR NEW.invoice_number = '' THEN
    IF NEW.number_prefix IS NULL OR NEW.number_prefix NOT IN ('M','A') THEN
      NEW.number_prefix := 'M';
    END IF;
    NEW.invoice_number := NEW.number_prefix || nextval('invoice_number_seq')::text;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_set_invoice_number ON invoices;
CREATE TRIGGER trg_set_invoice_number
BEFORE INSERT ON invoices
FOR EACH ROW
EXECUTE FUNCTION set_invoice_number();