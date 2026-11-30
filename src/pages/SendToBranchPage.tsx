import { useCallback, useEffect, useState } from 'react';
import {
  Send, Loader2, UploadCloud, AlertTriangle, FileText, ChevronLeft, Inbox, CheckCircle2,
} from 'lucide-react';
import { supabase, type Invoice } from '../lib/supabase';
import { formatRial, formatJalali, jalaliStringToDate, toPersianDigits } from '../lib/jalali';
import {
  DOC_TYPE_LABELS, SUB_CATEGORY_LABELS, CENTER_TYPE_LABELS,
} from './Dashboard';

function docTypeLabelOf(inv: Invoice): string {
  if (inv.doc_type === 'hospital' && inv.sub_category) {
    return `${DOC_TYPE_LABELS[inv.doc_type]} · ${SUB_CATEGORY_LABELS[inv.sub_category] ?? ''}`;
  }
  if (inv.doc_type === 'paramedical' && inv.center_type) {
    return `پاراکیلینیکی · ${CENTER_TYPE_LABELS[inv.center_type] ?? ''}`;
  }
  return DOC_TYPE_LABELS[inv.doc_type ?? ''] ?? '—';
}

export default function SendToBranchPage({ onChanged }: { onChanged: () => void }) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [assessedAmount, setAssessedAmount] = useState('');
  const formattedAssessedAmount = assessedAmount ? new Intl.NumberFormat('en-US').format(Number(assessedAmount.replace(/,/g, '') || 0)) : '';
  const [returnPatientName, setReturnPatientName] = useState('');
  const [returnNationalId, setReturnNationalId] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [returnDocument, setReturnDocument] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from('invoices')
      .select('*')
      .eq('workflow_stage', 'sent_to_assessor')
      .order('created_at', { ascending: false });
    if (!loadError && data) setInvoices(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selected = invoices.find((inv) => inv.id === selectedId) ?? null;

  function select(inv: Invoice) {
    setSelectedId(inv.id);
    setAssessedAmount('');
    setReturnPatientName('');
    setReturnNationalId('');
    setReturnReason('');
    setReturnDocument(null);
    setError(null);
    setSuccess(null);
  }

  async function handleSend() {
    if (!selected) return;

    const parsedAssessedAmount = Number(assessedAmount.replace(/,/g, ''));
    if (!assessedAmount || !Number.isFinite(parsedAssessedAmount) || parsedAssessedAmount < 0) {
      setError('مبلغ ارزیابی‌شده را به‌صورت معتبر وارد کنید.');
      return;
    }

    if (!returnPatientName.trim() || !returnNationalId.trim() || !returnReason.trim() || !returnDocument) {
      setError('اطلاعات عودت‌شده الزامی است: نام بیمار، کد ملی، علت عودت و تصویر سند را کامل کنید.');
      return;
    }
    if (!returnDocument.type.startsWith('image/') || returnDocument.size > 10 * 1024 * 1024) {
      setError('تصویر عودت‌شده باید از نوع تصویر و حداکثر ۱۰ مگابایت باشد.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (returnDocument) {
        const safeName = returnDocument.name.replace(/[^a-zA-Z0-9._-]/g, '_') || 'returned-expense-image';
        const path = `returns/${selected.id}/${crypto.randomUUID()}-${safeName}`;
        const { error: uploadError } = await supabase.storage
          .from('invoice-documents')
          .upload(path, returnDocument, { cacheControl: '3600', upsert: false });
        if (uploadError) throw uploadError;

        const { error: returnError } = await supabase
          .from('invoice_returned_expenses')
          .insert({
            invoice_id: selected.id,
            patient_name: returnPatientName.trim(),
            national_id: returnNationalId.trim(),
            reason: returnReason.trim(),
            document_path: path,
            document_name: returnDocument.name,
            mime_type: returnDocument.type,
            size_bytes: returnDocument.size,
          });
        if (returnError) throw returnError;
      }

      const { error: workflowError } = await supabase.rpc('send_invoice_to_branch', {
        p_invoice_id: selected.id,
        p_assessed_amount: parsedAssessedAmount,
      });
      if (workflowError) throw workflowError;

      setSuccess(`صورتحساب ${toPersianDigits(selected.invoice_number)} با موفقیت برای شعبه ارسال شد و منتظر تأیید نهایی مدیر است.`);
      setSelectedId(null);
      setAssessedAmount('');
      setReturnPatientName('');
      setReturnNationalId('');
      setReturnReason('');
      setReturnDocument(null);
      setInvoices((items) => items.filter((inv) => inv.id !== selected.id));
      onChanged();
    } catch {
      setError('ارسال سند به شعبه انجام نشد. لطفاً دوباره تلاش کنید.');
    }
    setBusy(false);
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="glass p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
            <Send className="w-5 h-5 text-cyan-300" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-100">ارسال ارزیاب</h1>
            <p className="text-sm text-slate-400 mt-0.5">
              پس از پایان بررسی، سند را همراه مبلغ ارزیابی‌شده برای شعبه ارسال کنید.
            </p>
          </div>
        </div>
      </div>

      {success && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm px-4 py-3 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {success}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm px-4 py-3 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="glass p-10 text-center text-slate-400">در حال بارگذاری...</div>
      ) : invoices.length === 0 ? (
        <div className="glass p-10 text-center">
          <Inbox className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400">در حال حاضر سندی برای ارسال به شعبه وجود ندارد.</p>
        </div>
      ) : (
        <>
          <div className="glass p-5 sm:p-6">
            <h2 className="font-bold text-sm text-slate-300 mb-3">
              اسناد در انتظار ارسال ({toPersianDigits(invoices.length)})
            </h2>
            <div className="space-y-2">
              {invoices.map((inv) => (
                <button
                  key={inv.id}
                  onClick={() => select(inv)}
                  className={`w-full flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-right transition ${
                    selectedId === inv.id
                      ? 'bg-cyan-500/10 border-cyan-400/40'
                      : 'bg-white/5 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-200">
                        <span dir="ltr">{toPersianDigits(inv.invoice_number)}</span>
                        {' · '}
                        {inv.medical_center}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {docTypeLabelOf(inv)} · مبلغ صورتحساب: {formatRial(inv.invoice_amount)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="hidden sm:inline text-xs text-slate-500">
                      دریافت: {formatJalali(jalaliStringToDate(inv.received_date))}
                    </span>
                    <ChevronLeft className="w-4 h-4 text-slate-500" />
                  </div>
                </button>
              ))}
            </div>
          </div>

          {selected && (
            <div className="glass p-5 sm:p-6 space-y-4 border-cyan-400/20">
              <div>
                <h3 className="font-bold text-cyan-100 flex items-center gap-2">
                  <Send className="w-4 h-4" />
                  ارسال ارزیاب به شعبه
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  سند <span dir="ltr">{toPersianDigits(selected.invoice_number)}</span> · {selected.medical_center}
                </p>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">مبلغ ارزیابی‌شده (ریال) <span className="text-rose-400">*</span></label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={formattedAssessedAmount}
                  onChange={(event) => setAssessedAmount(event.target.value.replace(/[^0-9]/g, ''))}
                  className="glass-input w-full sm:max-w-sm text-left"
                  placeholder="مبلغ نهایی ارزیابی"
                />
                {assessedAmount && (
                  <p className="text-xs text-slate-500 mt-1.5">{formatRial(Number(assessedAmount))}</p>
                )}
                <p className="text-xs text-slate-500 mt-1.5">
                  مبلغ ارزیابی‌شده نباید بیشتر از مبلغ صورتحساب ({formatRial(selected.invoice_amount)}) باشد.
                </p>
              </div>

              <div className="rounded-xl border border-amber-400/20 bg-amber-500/5 p-4">
                <h4 className="text-sm font-bold text-amber-100 flex items-center gap-2 mb-3">
                  <AlertTriangle className="w-4 h-4 text-amber-300" />
                  عودت‌شده (الزامی — اطلاعات هزینه عودت‌شده این مرکز را کامل کنید)
                </h4>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">نام بیمار</label>
                    <input value={returnPatientName} onChange={(event) => setReturnPatientName(event.target.value)} className="glass-input w-full" placeholder="نام و نام خانوادگی بیمار" />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">کد ملی</label>
                    <input value={returnNationalId} onChange={(event) => setReturnNationalId(event.target.value)} dir="ltr" className="glass-input w-full text-left" placeholder="کد ملی بیمار" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-400 mb-1.5">علت عودت</label>
                    <textarea value={returnReason} onChange={(event) => setReturnReason(event.target.value)} rows={2} className="glass-input w-full resize-none" placeholder="علت عودت هزینه را وارد کنید" />
                  </div>
                  <label className="sm:col-span-2 flex items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-3 cursor-pointer hover:bg-white/5 transition">
                    <UploadCloud className="w-4 h-4 text-amber-300" />
                    <span className="text-xs text-slate-300 truncate">{returnDocument?.name ?? 'بارگذاری تصویر سند عودت'}</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => setReturnDocument(event.target.files?.[0] ?? null)} />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button onClick={handleSend} disabled={busy} className="btn-primary">
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  ارسال ارزیاب به شعبه
                </button>
                <button onClick={() => select(selected)} disabled={busy} className="btn-ghost">
                  انصراف
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
