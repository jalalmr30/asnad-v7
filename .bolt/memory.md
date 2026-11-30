# Project memory

## Product intent & audience

- Medical Billing Management System for tracking medical center invoices/documents.
- Persian-language UI (RTL); primary users are medical center administrative staff.
- Core workflow: register documents/invoices, track dates (received, sent to evaluator), manage deadlines, store cloud documents, view dashboard and per-document details.

## Brand personality & voice

- Professional, clinical, calm. Persian copy used throughout UI and status labels.
- Terminology domain-specific: پاراکیلینیکی (paraclinic), ارزیاب (evaluator), تصویربرداری (imaging), داروخانه (pharmacy), فیزیوتراپی (physiotherapy), مطب دکتر (doctor's office), دندانپزشکی (dentistry), عینک (optics), آزمایشگاه (laboratory).

## Visual design & UX direction

- Dark glassmorphism theme; production-quality, non-cookie-cutter per `.bolt/prompt`.
- RTL layout; Persian/Shamsi (Jalali) calendar for all date inputs.
- Date pickers use direct month + year dropdowns (range ±10 years) instead of arrow-only navigation — applied to "تاریخ دریافت" (received) and "تاریخ ارسال به ارزیاب" (sent to evaluator).
- Form hierarchy: center category → (conditional) paraclinic center type → center name.
- Dashboard and details views show compound labels like "پاراکیلینیکی · داروخانه".
- Stack: vite-react, JSX + Tailwind, Lucide React icons, `@/` path alias to `src/`.

## Decisions, constraints & rationale

- Paraclinic documents require a sub-type selection stored in DB: Imaging, Pharmacy, Physiotherapy, Doctor's Office, Dentistry, Optics, Laboratory.
- Center type persisted and surfaced in dashboard + details (not just at entry).
- Month/year made directly editable to avoid repetitive arrow navigation for distant dates.
- No new UI/icon/theme packages; adhere to `.bolt/prompt` stack constraints.

## Open questions & assumptions

- Other center categories beyond "paraclinic" exist in the form (exact list unspecified); only paraclinic confirmed to have sub-types.
- Role-based access control rules and roles not yet detailed in observed context.
- Cloud document storage provider/integration not specified.
- Whether non-paraclinic categories should eventually gain their own sub-types is undecided.