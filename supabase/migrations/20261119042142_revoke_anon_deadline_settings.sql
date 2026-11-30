/*
# Revoke anon grants on deadline_settings

1. Changes
- حذف دسترسی‌های نقش ناشناس (anon) از جدول مهلت‌ها؛ دسترسی فقط برای کاربران واردشده.
*/

REVOKE ALL ON deadline_settings FROM anon;