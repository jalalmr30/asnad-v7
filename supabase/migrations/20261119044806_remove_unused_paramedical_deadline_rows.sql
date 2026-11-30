/*
# Remove unused paraclinic sub-type deadline rows

1. Summary
- The deadline settings UI no longer shows per-center-type deadlines for paraclinic
  documents. All paraclinic center types (imaging, pharmacy, physiotherapy, office,
  optics, laboratory) now follow the general "paramedical" deadline.
- Dentistry (dental) keeps its own dedicated deadline.

2. Changes
- Table `deadline_settings`: delete rows where category = 'paramedical' and
  center_type is one of imaging, laboratory, office, optics, pharmacy, physiotherapy.
  These rows only held default seed values (30 days) and are no longer editable
  or consulted by the application.

3. Security
- No changes to RLS, policies, or grants.
*/

DELETE FROM deadline_settings
WHERE category = 'paramedical'
  AND center_type IN ('imaging', 'laboratory', 'office', 'optics', 'pharmacy', 'physiotherapy');