import { useState, useEffect, type FormEvent } from 'react';
import { ArrowRight, Plus, Loader2, Paperclip, X, FileText } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { toPersianDigits, jalaliStringToDate, formatJalali, formatRial, addJalaliDays } from '../lib/jalali';
import JalaliDateField from '../lib/JalaliDateField';
import { useAuth } from '../lib/auth';

const CENTER_TYPES = [
  ['imaging', 'تصویربرداری'],
  ['pharmacy', 'داروخانه'],
  ['physiotherapy', 'فیزیوتراپی'],
  ['office', 'مطب دکتر'],
  ['dental', 'دندانپزشکی'],
  ['optics', 'عینک'],
  ['laboratory', 'آزمایشگاه'],
] as const;

export default function CreateInvoicePage({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [docType, setDocType] = useState<'hospital' | 'paramedical' | ''>('');
  const [subCategory, setSubCategory] = useState<'contract_party' | 'non_contract_party' | 'hozeh' | ''>('');
  const [centerType, setCenterType] = useState('');
  const [medicalCenter, setMedicalCenter] = useState('');
  const [invoiceAmount, setInvoiceAmount] = useState('');
  const formattedInvoiceAmount = invoiceAmount ? new Intl.NumberFormat('en-US').format(Number(invoiceAmount.replace(/,/g, '') || 0)) : '';
  const [deadlineDays, setDeadlineDays] = useState<number | null>(null);
  const [receivedDate, setReceivedDate] = useState('');
  const [sentDate, setSentDate] = useState('');
  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deadlineCategory =
    docType === 'paramedical'
      ? 'paramedical'
      : subCategory === 'contract_party'
      ? 'hospital_contract'
      : subCategory === 'non_contract_party'
      ? 'hospital_non_contract'
      : subCategory === 'hozeh'
      ? 'domain'
      : null;

  useEffect(() => {
    if (!deadlineCategory) return;
    (async () => {
      // دندانپزشکی مهلت اختصاصی دارد؛ سایر انواع پاراکیلینیکی از مهلت عمومی پاراکیلینیکی پیروی می‌کنند
      let query = supabase.from('deadline_settings').select('days').eq('category', deadlineCategory);
      if (deadlineCategory === 'paramedical') {
        query = centerType === 'dental' ? query.eq('center_type', 'dental') : query.is('center_type', null);
      }
      const { data } = await query.maybeSingle();
      setDeadlineDays(data?.days ?? null);
    })();
  }, [deadlineCategory, centerType]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!docType) return setError('نوع سند را انتخاب کنید.');
    if (docType === 'hospital' && !subCategory) return setError('برای سند بیمارستانی، دسته را انتخاب کنید.');
    if (docType === 'paramedical' && !centerType) return setError('برای سند پاراکیلینیکی، نوع مرکز را انتخاب کنید.');
    if (!medicalCenter.trim()) return setError('نام مرکز را وارد کنید.');
    const parsedInvoiceAmount = Number(invoiceAmount.replace(/,/g, ''));
    if (!invoiceAmount || !Number.isFinite(parsedInvoiceAmount) || parsedInvoiceAmount < 0) return setError('مبلغ صورتحساب را به‌صورت معتبر وارد کنید.');
    if (!receivedDate) return setError('تاریخ دریافت را انتخاب کنید.');
    if (!sentDate) return setError('تاریخ ارسال به ارزیاب را انتخاب کنید.');

    setBusy(true);
    try {
      const category =
        docType === 'paramedical'
          ? 'non_contract_party'
          : subCategory === 'hozeh'
          ? 'domain'
          : subCategory;

      const deadlineDate = addJalaliDays(sentDate, deadlineDays ?? 30);

      const { data: invoice, error: invError } = await supabase
        .from('invoices')
        .insert({
          medical_center: medicalCenter.trim(),
          category,
          doc_type: docType,
          sub_category: docType === 'hospital' ? subCategory : null,
          center_type: docType === 'paramedical' ? centerType : null,
          received_date: receivedDate,
          sent_to_assessor_date: sentDate,
          workflow_stage: 'sent_to_assessor',
          invoice_amount: parsedInvoiceAmount,
          deadline_date: deadlineDate,
          assessment_deadline_days: deadlineDays,
          number_prefix: isAdmin ? 'M' : 'A',
          notes: notes.trim(),
        })
        .select()
        .single();
      if (invError) throw invError;

      if (files.length > 0) {
        for (const file of files) {
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_') || 'document';
          const path = `${invoice.id}/${Date.now()}-${safeName}`;
          const { error: upError } = await supabase.storage
            .from('invoice-documents')
            .upload(path, file, { cacheControl: '3600', upsert: false });
          if (upError) throw upError;
          const { error: docError } = await supabase.from('invoice_documents').insert({
            invoice_id: invoice.id,
            file_name: file.name,
            storage_path: path,
            mime_type: file.type || 'application/octet-stream',
            size_bytes: file.size,
          });
          if (docError) throw docError;
        }
      }

      onDone();
    } catch (err) {
      setError('ثبت سند ناموفق بود: ' + (err instanceof Error ? err.message : 'خطای ناشناخته'));
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <button onClick={onDone} className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200 transition">
        <ArrowRight className="w-4 h-4" />
        بازگشت به داشبورد
      </button>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="glass p-5 sm:p-6 space-y-5">
          <h2 className="font-bold text-lg">ثبت سند</h2>

          {/* ۱. نوع سند */}
          <div>
            <label className="block text-sm text-slate-300 mb-2">نوع سند <span className="text-rose-400">*</span></label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => { setDocType('hospital'); setSubCategory(''); setCenterType(''); }}
                className={`rounded-xl border px-4 py-3 text-sm font-medium transition ${
                  docType === 'hospital'
                    ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-100'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                بیمارستانی
              </button>
              <button
                type="button"
                onClick={() => { setDocType('paramedical'); setSubCategory(''); setCenterType(''); }}
                className={`rounded-xl border px-4 py-3 text-sm font-medium transition ${
                  docType === 'paramedical'
                    ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-100'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                پاراکیلینیکی
              </button>
            </div>
          </div>

          {/* ۲. نوع مرکز پاراکیلینیکی */}
          {docType === 'paramedical' && (
            <div>
              <label className="block text-sm text-slate-300 mb-2">نوع مرکز <span className="text-rose-400">*</span></label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {CENTER_TYPES.map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCenterType(k)}
                    className={`rounded-xl border px-3 py-3 text-sm font-medium transition ${
                      centerType === k
                        ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-100'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ۳. دسته سند بیمارستانی */}
          {docType === 'hospital' && (
            <div>
              <label className="block text-sm text-slate-300 mb-2">دسته <span className="text-rose-400">*</span></label>
              <div className="grid grid-cols-3 gap-3">
                {([
                  ['contract_party', 'طرف قرارداد'],
                  ['non_contract_party', 'غیر طرف قرارداد'],
                  ['hozeh', 'حوزه علمیه'],
                ] as const).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSubCategory(k)}
                    className={`rounded-xl border px-3 py-3 text-sm font-medium transition ${
                      subCategory === k
                        ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-100'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ۴. نام مرکز */}
          <div>
            <label className="block text-sm text-slate-300 mb-1.5">نام مرکز <span className="text-rose-400">*</span></label>
            <input value={medicalCenter} onChange={(e) => setMedicalCenter(e.target.value)} className="glass-input w-full" placeholder="مثال: بیمارستان امام خمینی" />
          </div>

          <div>
            <label className="block text-sm text-slate-300 mb-1.5">مبلغ صورتحساب (ریال) <span className="text-rose-400">*</span></label>
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={formattedInvoiceAmount}
              onChange={(e) => setInvoiceAmount(e.target.value.replace(/[^0-9]/g, ''))}
              className="glass-input w-full text-left"
              placeholder="مثال: 1,500,000,000"
            />
            {invoiceAmount && (
              <p className="text-xs text-slate-500 mt-1.5">{formatRial(Number(invoiceAmount))}</p>
            )}
          </div>

          {/* ۵ و ۶. تاریخ دریافت و ارسال */}
          <div className="grid sm:grid-cols-2 gap-4">
            <JalaliDateField label="تاریخ دریافت" value={receivedDate} onChange={setReceivedDate} required />
            <JalaliDateField label="تاریخ ارسال به ارزیاب" value={sentDate} onChange={setSentDate} required />
          </div>

          {/* توضیحات */}
          <div>
            <label className="block text-sm text-slate-300 mb-1.5">توضیحات</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="glass-input w-full resize-none" placeholder="یادداشت‌های مربوط به این سند..." />
          </div>

          {/* مهلت ارزیابی */}
          {sentDate && (
            <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm">
              <span className="text-slate-400">مهلت ارزیابی: </span>
              {deadlineDays ? (
                <span className="text-slate-200">
                  از زمان ارسال به ارزیاب، {toPersianDigits(deadlineDays)} روز تقویمی — پایان مهلت:{' '}
                  <span className="text-cyan-300">
                    {formatJalali(jalaliStringToDate(addJalaliDays(sentDate, deadlineDays)))}
                  </span>
                </span>
              ) : (
                <span className="text-slate-500">مهلت برای این دسته تعریف نشده؛ پیش‌فرض ۳۰ روز</span>
              )}
            </div>
          )}

          {/* شماره ثبت */}
          <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm">
            <span className="text-slate-400">شماره ثبت: </span>
            <span className="font-bold text-cyan-300" dir="ltr">
              {isAdmin ? 'M' : 'A'}{toPersianDigits('...')}
            </span>
            <span className="text-slate-500 text-xs"> — پس از ثبت به‌صورت خودکار تولید می‌شود</span>
          </div>
        </div>

        {/* مدارک پیوست */}
        <div className="glass p-5 sm:p-6">
          <h2 className="font-bold text-lg mb-4">مدارک پیوست (تصویر سند)</h2>
          <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-white/15 rounded-xl p-8 cursor-pointer hover:border-cyan-400/40 hover:bg-white/5 transition">
            <Paperclip className="w-6 h-6 text-slate-400" />
            <span className="text-sm text-slate-400">تصویر سند یا فایل PDF را انتخاب کنید</span>
            <input
              type="file"
              multiple
              accept="application/pdf,image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) setFiles((f) => [...f, ...Array.from(e.target.files!)]);
              }}
            />
          </label>
          {files.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {files.map((f, i) => (
                <span key={i} className="inline-flex items-center gap-2 rounded-lg bg-white/5 border border-white/10 px-3 py-1.5 text-xs">
                  <FileText className="w-3.5 h-3.5 text-cyan-400" />
                  {f.name}
                  <button type="button" onClick={() => setFiles((files) => files.filter((_, idx) => idx !== i))}>
                    <X className="w-3.5 h-3.5 text-slate-400 hover:text-rose-400" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm px-4 py-3">{error}</div>
        )}

        <div className="flex gap-3">
          <button type="submit" disabled={busy} className="btn-primary min-w-40">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {busy ? 'در حال ثبت...' : 'ثبت سند'}
          </button>
          <button type="button" onClick={onDone} className="btn-ghost">انصراف</button>
        </div>
      </form>
    </div>
  );
}
