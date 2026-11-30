/*
# Revoke anon grants on invoice tables

1. Changes
- حذف دسترسی‌های نقش ناشناس (anon) از همه جداول سامانه؛ چون سامانه ورود دارد،
  فقط کاربران واردشده (authenticated) باید به داده‌ها دسترسی داشته باشند.
2. Security
- سطح دسترسی حداقلی: anon دیگر هیچ دسترسی‌ای به جداول ندارد.
*/

REVOKE ALL ON app_users FROM anon;
REVOKE ALL ON invoices FROM anon;
REVOKE ALL ON invoice_patients FROM anon;
REVOKE ALL ON invoice_documents FROM anon;