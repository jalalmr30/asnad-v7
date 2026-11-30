import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowRight, Loader2, Trash2, Download, Eye, FileText, Image as ImageIcon, CheckCircle2, AlertTriangle, PackageCheck,
} from 'lucide-react';
import { supabase, type Invoice, type InvoiceDocument, type InvoiceReturnedExpense, type InvoiceStatus } from '../lib/supabase';
import {
  STATUS_LABELS, daysBetween, formatAmount, formatRial, formatJalali,
  jalaliStringToDate, toPersianDigits,
} from '../lib/jalali';
import { useAuth } from '../lib/auth';
import {
  computeEffectiveStatus, getInvoicePosition, WARNING_DAYS,
  DOC_TYPE_LABELS, SUB_CATEGORY_LABELS, CENTER_TYPE_LABELS,
  POSITION_LABELS, POSITION_STYLES,
} from './Dashboard';

export default function InvoiceDetailPage({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [documents, setDocuments] = useState<InvoiceDocument[]>([]);
  const [returnedExpenses, setReturnedExpenses] = useState<InvoiceReturnedExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [{ data: inv, error: invErr }, { data: docs }, { data: returns }] = await Promise.all([
        supabase.from('invoices').select('*').eq('id', id).maybeSingle(),
        supabase.from('invoice_documents').select('*').eq('invoice_id', id).order('created_at'),
        supabase.from('invoice_returned_expenses').select('*').eq('invoice_id', id).order('created_at'),
      ]);
      if (invErr || !inv) {
        setError('صورتحساب یافت نشد.');
      } else {
        setInvoice(inv);
        setDocuments(docs ?? []);
        setReturnedExpenses(returns ?? []);
      }
      setLoading(false);
    })();
  }, [id]);

  if (loading) return <div className="glass p-10 text-center text-slate-400">در حال بارگذاری...</div>;
  if (error || !invoice) return <div className="glass p-10 text-center text-rose-300">{error ?? 'خطا'}</div>;

  const eff = computeEffectiveStatus(invoice);
  const position = getInvoicePosition(invoice);
  const deadline = jalaliStringToDate(invoice.deadline_date);
  const remaining = daysBetween(new Date(), deadline);
  const docTypeLabel =
    invoice.doc_type === 'hospital' && invoice.sub_category
      ? `${DOC_TYPE_LABELS[invoice.doc_type]} · ${SUB_CATEGORY_LABELS[invoice.sub_category] ?? ''}`
      : invoice.doc_type === 'paramedical' && invoice.center_type
      ? `پاراکیلینیکی · ${CENTER_TYPE_LABELS[invoice.center_type] ?? ''}`
      : DOC_TYPE_LABELS[invoice.doc_type ?? ''] ?? '—';

  async function changeStatus(status: InvoiceStatus) {
    if (!invoice) return;
    setBusy(true);
    const { data, error } = await supabase
      .from('invoices')
      .update({ status })
      .eq('id', invoice.id)
      .select()
      .single();
    if (!error && data) setInvoice(data);
    setBusy(false);
  }

  async function confirmBranchReceipt() {
    if (!invoice || !isAdmin || position !== 'sent_to_branch') return;
    if (!window.confirm('آیا دریافت این سند توسط شعبه را تأیید می‌کنید؟')) return;

    setBusy(true);
    setError(null);
    const { error: confirmError } = await supabase.rpc('confirm_branch_receipt', {
      p_invoice_id: invoice.id,
    });
    if (confirmError) {
      setError('تأیید دریافت شعبه انجام نشد. لطفاً دوباره تلاش کنید.');
    } else {
      setInvoice({ ...invoice, workflow_stage: 'branch_received' });
      onChanged();
    }
    setBusy(false);
  }

  async function approveCompletion() {
    if (!invoice || !isAdmin || position !== 'sent_to_branch') return;
    if (!window.confirm('آیا تأیید نهایی این سند و انتقال آن به موقعیت تکمیل‌شده را تأیید می‌کنید؟')) return;

    setBusy(true);
    setError(null);
    const { error: approvalError } = await supabase.rpc('approve_invoice_completion', {
      p_invoice_id: invoice.id,
    });
    if (approvalError) {
      setError('تأیید نهایی انجام نشد. لطفاً دوباره تلاش کنید.');
    } else {
      setInvoice({ ...invoice, workflow_stage: 'completed', status: 'completed' });
      setReturnedExpenses((items) => items.map((item) => ({
        ...item,
        manager_approved: true,
        approved_by: user?.id ?? item.approved_by,
        approved_at: new Date().toISOString(),
      })));
      onChanged();
    }
    setBusy(false);
  }

  async function handleUpload(files: FileList | null) {
    if (!files || !invoice || !isAdmin) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_') || 'document';
        const path = `${invoice.id}/${Date.now()}-${safeName}`;
        const { error: upErr } = await supabase.storage
          .from('invoice-documents')
          .upload(path, file, { cacheControl: '3600', upsert: false });
        if (upErr) throw upErr;
        const { data: doc, error: docErr } = await supabase
          .from('invoice_documents')
          .insert({
            invoice_id: invoice.id,
            file_name: file.name,
            storage_path: path,
            mime_type: file.type || 'application/octet-stream',
            size_bytes: file.size,
          })
          .select()
          .single();
        if (docErr) throw docErr;
        setDocuments((d) => [...d, doc]);
      }
    } catch (err) {
      setError('بارگذاری فایل ناموفق بود: ' + (err instanceof Error ? err.message : 'خطای ناشناخته'));
    }
    setBusy(false);
  }

  async function handleDeleteDoc(doc: InvoiceDocument) {
    if (!isAdmin) return;
    setBusy(true);
    await supabase.storage.from('invoice-documents').remove([doc.storage_path]);
    const { error } = await supabase.from('invoice_documents').delete().eq('id', doc.id);
    if (!error) setDocuments((d) => d.filter((x) => x.id !== doc.id));
    setBusy(false);
  }

  async function viewDoc(doc: InvoiceDocument) {
    const { data } = await supabase.storage.from('invoice-documents').createSignedUrl(doc.storage_path, 300);
    if (data?.signedUrl) {
      if (doc.mime_type.startsWith('image/')) {
        setPreviewUrl(data.signedUrl);
      } else {
        window.open(data.signedUrl, '_blank');
      }
    }
  }

  async function downloadDoc(doc: InvoiceDocument) {
    const { data } = await supabase.storage.from('invoice-documents').createSignedUrl(doc.storage_path, 300, {
      download: doc.file_name,
    });
    if (data?.signedUrl) window.open(data.signedUrl, '_blank');
  }

  async function viewReturnedExpense(expense: InvoiceReturnedExpense) {
    const { data } = await supabase.storage.from('invoice-documents').createSignedUrl(expense.document_path, 300);
    if (data?.signedUrl) setPreviewUrl(data.signedUrl);
  }

  async function deleteInvoice() {
    if (!invoice || !isAdmin) return;
    if (!window.confirm('آیا از حذف این صورتحساب و همه اطلاعات و مدارک آن مطمئن هستید؟')) return;
    setBusy(true);
    const paths = documents.map((d) => d.storage_path);
    if (paths.length > 0) await supabase.storage.from('invoice-documents').remove(paths);
    await supabase.from('invoices').delete().eq('id', invoice.id);
    onChanged();
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <button onClick={onChanged} className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200 transition">
          <ArrowRight className="w-4 h-4" />
          بازگشت به داشبورد
        </button>
        {isAdmin && (
          <button onClick={deleteInvoice} disabled={busy} className="btn-danger">
            <Trash2 className="w-4 h-4" />
            حذف صورتحساب
          </button>
        )}
      </div>

      <div className="glass p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-sm text-slate-400">شماره صورتحساب</div>
            <div className="text-xl font-bold text-cyan-300" dir="ltr">{toPersianDigits(invoice.invoice_number)}</div>
          </div>
          <span className={`inline-block rounded-full border px-4 py-1.5 text-sm ${
            eff === 'completed' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
            : eff === 'overdue' ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
            : eff === 'near_deadline' ? 'bg-orange-500/15 text-orange-300 border-orange-400/30'
            : eff === 'in_review' ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
            : 'bg-slate-500/15 text-slate-300 border-slate-400/30'
          }`}>
            {STATUS_LABELS[eff]}
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6 text-sm">
          <Info label="نوع سند" value={docTypeLabel} />
          <Info
            label="موقعیت"
            value={
              <span className={`inline-block rounded-full border px-3 py-1 text-xs ${POSITION_STYLES[position]}`}>
                {POSITION_LABELS[position]}
              </span>
            }
          />
          <Info label="مرکز" value={invoice.medical_center} />
          <Info label="مبلغ صورتحساب" value={formatRial(invoice.invoice_amount)} />
          {invoice.assessed_amount !== null && (
            <Info label="مبلغ ارزیابی‌شده" value={formatRial(invoice.assessed_amount)} />
          )}
          <Info label="تاریخ دریافت" value={formatJalali(jalaliStringToDate(invoice.received_date))} />
          <Info label="تاریخ ارسال به ارزیاب" value={invoice.sent_to_assessor_date ? formatJalali(jalaliStringToDate(invoice.sent_to_assessor_date)) : '—'} />
          <Info
            label="مهلت رسیدگی"
            value={
              <span>
                {formatJalali(deadline)}
                {eff !== 'completed' && (
                  <span className={`block text-xs mt-1 ${remaining < 0 ? 'text-rose-400' : remaining <= WARNING_DAYS ? 'text-orange-400' : 'text-slate-500'}`}>
                    {remaining < 0
                      ? `هشدار تأخیر: ${toPersianDigits(Math.abs(remaining))} روز گذشته از مهلت`
                      : remaining <= WARNING_DAYS
                      ? `هشدار: تنها ${toPersianDigits(remaining)} روز تا پایان مهلت`
                      : `${toPersianDigits(remaining)} روز باقی‌مانده`}
                  </span>
                )}
              </span>
            }
          />
        </div>

        {invoice.notes && (
          <div className="mt-5 rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-slate-300 leading-7">
            {invoice.notes}
          </div>
        )}

        {isAdmin && (
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 ml-1">تغییر وضعیت مهلت:</span>
            {(Object.keys(STATUS_LABELS).filter((key) => key !== 'completed') as InvoiceStatus[]).map((s) => (
              <button
                key={s}
                onClick={() => changeStatus(s)}
                disabled={busy || invoice.status === s}
                className={`rounded-lg px-3 py-1.5 text-xs border transition ${
                  invoice.status === s
                    ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                {STATUS_LABELS[s]}
              </button>
            ))}
          </div>
        )}

        {position === 'sent_to_branch' && isAdmin && (
          <div className="mt-5 rounded-2xl border border-teal-400/20 bg-teal-500/5 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-teal-100">تأیید دریافت شعبه</h3>
              <p className="text-xs text-slate-400 mt-1">دریافت سند از ارزیاب توسط شعبه را تأیید کنید تا سند به مرحله تأیید نهایی برود.</p>
            </div>
            <button onClick={confirmBranchReceipt} disabled={busy} className="btn-primary bg-teal-500/80 hover:bg-teal-500">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackageCheck className="w-4 h-4" />}
              تأیید دریافت شعبه
            </button>
          </div>
        )}

        {position === 'branch_received' && isAdmin && (
          <div className="mt-5 rounded-2xl border border-emerald-400/20 bg-emerald-500/5 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-emerald-100">تأیید نهایی مدیر</h3>
              <p className="text-xs text-slate-400 mt-1">پس از بررسی سند و موارد عودتی، تأیید نهایی را ثبت کنید.</p>
            </div>
            <button onClick={approveCompletion} disabled={busy} className="btn-primary bg-emerald-500/80 hover:bg-emerald-500">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              تأیید نهایی و تکمیل سند
            </button>
          </div>
        )}
      </div>

      {returnedExpenses.length > 0 && (
        <div className="glass p-5 sm:p-6 border-amber-400/20">
          <h2 className="font-bold text-lg mb-4 flex items-center gap-2 text-amber-100">
            <AlertTriangle className="w-5 h-5 text-amber-300" />
            عودت‌شده ({toPersianDigits(returnedExpenses.length)})
          </h2>
          <div className="space-y-3">
            {returnedExpenses.map((expense) => (
              <div key={expense.id} className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-2">
                <div className="grid sm:grid-cols-3 gap-3 text-sm">
                  <Info label="نام بیمار" value={expense.patient_name} />
                  <Info label="کد ملی" value={<span dir="ltr">{expense.national_id}</span>} />
                  <Info label="وضعیت بررسی" value={expense.manager_approved ? 'تأیید شده' : 'منتظر تأیید مدیر'} />
                </div>
                <div className="text-sm text-slate-300 leading-6"><span className="text-slate-500">علت عودت: </span>{expense.reason}</div>
                <button onClick={() => viewReturnedExpense(expense)} className="inline-flex items-center gap-2 text-xs text-cyan-300 hover:text-cyan-200 transition">
                  <Eye className="w-4 h-4" /> مشاهده تصویر سند عودت
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="glass p-5 sm:p-6">
        <h2 className="font-bold text-lg mb-4 flex items-center gap-2">
          <FileText className="w-5 h-5 text-cyan-400" />
          مدارک پیوست ({toPersianDigits(documents.length)})
        </h2>
        {isAdmin && (
          <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-white/15 rounded-xl p-6 cursor-pointer hover:border-cyan-400/40 hover:bg-white/5 transition mb-4">
            {busy ? <Loader2 className="w-5 h-5 animate-spin text-slate-400" /> : <FileText className="w-5 h-5 text-slate-400" />}
            <span className="text-sm text-slate-400">افزودن فایل PDF یا تصویر...</span>
            <input type="file" multiple accept="application/pdf,image/*" className="hidden" onChange={(e) => handleUpload(e.target.files)} />
          </label>
        )}
        {documents.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-4">فایلی پیوست نشده است.</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {documents.map((doc) => (
              <div key={doc.id} className="flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 px-4 py-3">
                {doc.mime_type.startsWith('image/') ? <ImageIcon className="w-5 h-5 text-sky-400 shrink-0" /> : <FileText className="w-5 h-5 text-rose-400 shrink-0" />}
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate">{doc.file_name}</div>
                  <div className="text-xs text-slate-500">{formatAmount(doc.size_bytes / 1024)} کیلوبایت</div>
                </div>
                <button onClick={() => viewDoc(doc)} title="مشاهده" className="p-2 rounded-lg hover:bg-white/10 text-slate-300 transition">
                  <Eye className="w-4 h-4" />
                </button>
                <button onClick={() => downloadDoc(doc)} title="دانلود" className="p-2 rounded-lg hover:bg-white/10 text-slate-300 transition">
                  <Download className="w-4 h-4" />
                </button>
                {isAdmin && (
                  <button onClick={() => handleDeleteDoc(doc)} title="حذف" className="p-2 rounded-lg hover:bg-rose-500/15 text-rose-400 transition">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm px-4 py-3">{error}</div>
      )}

      {previewUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setPreviewUrl(null)}>
          <img src={previewUrl} alt="پیش‌نمایش" className="max-w-full max-h-full rounded-xl shadow-2xl" onClick={(e) => e.stopPropagation()} />
          <button onClick={() => setPreviewUrl(null)} className="absolute top-4 left-4 btn-ghost">بستن</button>
        </div>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl bg-white/5 border border-white/5 px-4 py-3">
      <div className="text-xs text-slate-500 mb-1">{label}</div>
      <div className="text-sm text-slate-200">{value}</div>
    </div>
  );
}
