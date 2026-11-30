import { useMemo, useState } from 'react';
import {
  FileText, Clock, CheckCircle2, AlertTriangle, Timer, Search, Plus, Eye, ChevronLeft, BellRing,
} from 'lucide-react';
import type { Invoice } from '../lib/supabase';
import {
  daysBetween, formatJalali,
  toPersianDigits, jalaliStringToDate,
} from '../lib/jalali';

export const DOC_TYPE_LABELS: Record<string, string> = {
  hospital: 'بیمارستانی',
  paramedical: 'پاراکیلینیکی',
};

export const SUB_CATEGORY_LABELS: Record<string, string> = {
  contract_party: 'طرف قرارداد',
  non_contract_party: 'غیر طرف قرارداد',
  hozeh: 'حوزه علمیه',
};

export const CENTER_TYPE_LABELS: Record<string, string> = {
  imaging: 'تصویربرداری',
  pharmacy: 'داروخانه',
  physiotherapy: 'فیزیوتراپی',
  office: 'مطب دکتر',
  dental: 'دندانپزشکی',
  optics: 'عینک',
  laboratory: 'آزمایشگاه',
};

type Props = {
  invoices: Invoice[];
  returnedInvoiceIds: Set<string>;
  loading: boolean;
  isAdmin: boolean;
  onOpen: (invoice: Invoice) => void;
  onNew: () => void;
};

export const WARNING_DAYS = 2;

export type InvoicePosition = 'received' | 'sent_to_assessor' | 'sent_to_branch' | 'branch_received' | 'completed';

export function getInvoicePosition(inv: Invoice): InvoicePosition {
  if (inv.workflow_stage) return inv.workflow_stage;
  if (inv.status === 'completed') return 'completed';
  if (inv.sent_to_assessor_date) return 'sent_to_assessor';
  return 'received';
}

export const POSITION_LABELS: Record<InvoicePosition, string> = {
  received: 'دریافت شده',
  sent_to_assessor: 'ارسال به ارزیاب',
  sent_to_branch: 'ارسال ارزیاب به شعبه',
  branch_received: 'تأیید دریافت شعبه',
  completed: 'تکمیل شده',
};

export const POSITION_STYLES: Record<InvoicePosition, string> = {
  received: 'bg-slate-500/15 text-slate-300 border-slate-400/30',
  sent_to_assessor: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  sent_to_branch: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  branch_received: 'bg-teal-500/15 text-teal-300 border-teal-400/30',
  completed: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
};

export function computeEffectiveStatus(inv: Invoice): Invoice['status'] {
  if (inv.status === 'completed') return 'completed';
  const today = new Date();
  const deadline = jalaliStringToDate(inv.deadline_date);
  const diff = daysBetween(today, deadline);
  if (diff < 0) return 'overdue';
  if (diff <= WARNING_DAYS) return 'near_deadline';
  return inv.status === 'in_review' ? 'in_review' : 'pending_review';
}

export default function Dashboard({ invoices, returnedInvoiceIds, loading, isAdmin, onOpen, onNew }: Props) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');

  const stats = useMemo(() => {
    const s = { total: invoices.length, pending: 0, completed: 0, overdue: 0, near: 0 };
    for (const inv of invoices) {
      const st = computeEffectiveStatus(inv);
      if (st === 'pending_review' || st === 'in_review') s.pending++;
      else if (st === 'completed') s.completed++;
      else if (st === 'overdue') s.overdue++;
      else if (st === 'near_deadline') s.near++;
    }
    return s;
  }, [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim();
    return invoices
      .filter((inv) => {
        if (category !== 'all' && inv.category !== category) return false;
        if (status !== 'all' && computeEffectiveStatus(inv) !== status) return false;
        if (q) {
          const hay = `${inv.invoice_number} ${inv.medical_center}`;
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [invoices, search, category, status]);

  const cards = [
    { label: 'کل صورتحساب‌ها', value: stats.total, icon: FileText, color: 'from-sky-500/20 to-sky-500/5 text-sky-300' },
    { label: 'در حال بررسی', value: stats.pending, icon: Clock, color: 'from-amber-500/20 to-amber-500/5 text-amber-300' },
    { label: 'تکمیل‌شده', value: stats.completed, icon: CheckCircle2, color: 'from-emerald-500/20 to-emerald-500/5 text-emerald-300' },
    { label: 'دارای تأخیر', value: stats.overdue, icon: AlertTriangle, color: 'from-rose-500/20 to-rose-500/5 text-rose-300' },
    { label: 'نزدیک به سررسید', value: stats.near, icon: Timer, color: 'from-orange-500/20 to-orange-500/5 text-orange-300' },
  ];

  return (
    <div className="space-y-6">
      {isAdmin && invoices.some((inv) => ['sent_to_branch', 'branch_received'].includes(inv.workflow_stage)) && (
        <div className="glass border-amber-400/30 bg-amber-500/10 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <BellRing className="w-5 h-5 text-amber-300 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <h2 className="font-bold text-amber-100">اسناد در جریان بررسی نهایی</h2>
              <p className="text-sm text-amber-200/70 mt-1">
                {toPersianDigits(invoices.filter((inv) => ['sent_to_branch', 'branch_received'].includes(inv.workflow_stage)).length)} صورتحساب پس از ارسال ارزیاب به شعبه منتظر اقدام شماست (تأیید دریافت شعبه و سپس تأیید نهایی).
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                {invoices.filter((inv) => ['sent_to_branch', 'branch_received'].includes(inv.workflow_stage)).slice(0, 4).map((inv) => (
                  <button key={inv.id} onClick={() => onOpen(inv)} className="rounded-lg border border-amber-300/25 bg-amber-400/10 px-3 py-1.5 text-xs text-amber-100 hover:bg-amber-400/20 transition">
                    {toPersianDigits(inv.invoice_number)} · {inv.medical_center}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {cards.map((c) => (
          <div key={c.label} className={`glass p-4 sm:p-5 bg-gradient-to-br ${c.color} border-white/10`}>
            <div className="flex items-center justify-between">
              <span className="text-2xl sm:text-3xl font-bold">{toPersianDigits(c.value)}</span>
              <c.icon className="w-5 h-5 opacity-70" />
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-2">{c.label}</p>
          </div>
        ))}
      </div>

      <div className="glass p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جست‌وجو بر اساس شماره صورتحساب یا مرکز درمانی..."
              className="glass-input w-full pr-10"
            />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="glass-input sm:w-44">
            <option value="all">همه دسته‌ها</option>
            <option value="hospital_contract">بیمارستانی طرف قرارداد</option>
            <option value="hospital_non_contract">بیمارستانی غیر طرف قرارداد</option>
            <option value="domain">حوزه علمیه</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="glass-input sm:w-44">
            <option value="all">همه وضعیت‌ها</option>
            <option value="pending_review">در انتظار بررسی</option>
            <option value="in_review">در حال بررسی</option>
            <option value="completed">تکمیل‌شده</option>
            <option value="near_deadline">نزدیک به سررسید</option>
            <option value="overdue">معوق</option>
          </select>
          {isAdmin && (
            <button onClick={onNew} className="btn-primary shrink-0">
              <Plus className="w-4 h-4" />
              ثبت صورتحساب
            </button>
          )}
        </div>
      </div>

      <div className="glass overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-slate-400">در حال بارگذاری...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-slate-400">صورتحسابی یافت نشد.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[760px]">
              <thead>
                <tr className="text-slate-400 text-xs border-b border-white/10">
                  <th className="text-right font-medium px-4 py-3">شماره</th>
                  <th className="text-right font-medium px-4 py-3">نوع سند</th>
                  <th className="text-right font-medium px-4 py-3">مرکز</th>
                  <th className="text-right font-medium px-4 py-3">تاریخ دریافت</th>
                  <th className="text-right font-medium px-4 py-3">ارسال به ارزیاب</th>
                  <th className="text-right font-medium px-4 py-3">مهلت</th>
                  <th className="text-right font-medium px-4 py-3">وضعیت</th>
                  <th className="text-right font-medium px-4 py-3">عودت</th>
                  <th className="text-right font-medium px-4 py-3">موقعیت</th>
                  <th className="text-right font-medium px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((inv) => {
                  const eff = computeEffectiveStatus(inv);
                  const position = getInvoicePosition(inv);
                  const deadline = jalaliStringToDate(inv.deadline_date);
                  const remaining = daysBetween(new Date(), deadline);
                  const docTypeLabel =
                    inv.doc_type === 'hospital' && inv.sub_category
                      ? `بیمارستانی · ${SUB_CATEGORY_LABELS[inv.sub_category] ?? ''}`
                      : inv.doc_type === 'paramedical' && inv.center_type
                      ? `پاراکیلینیکی · ${CENTER_TYPE_LABELS[inv.center_type] ?? ''}`
                      : DOC_TYPE_LABELS[inv.doc_type ?? ''] ?? '—';
                  return (
                    <tr
                      key={inv.id}
                      onClick={() => onOpen(inv)}
                      className="border-b border-white/5 hover:bg-white/5 cursor-pointer transition"
                    >
                      <td className="px-4 py-3 font-medium text-cyan-300" dir="ltr">{toPersianDigits(inv.invoice_number)}</td>
                      <td className="px-4 py-3 text-slate-300">{docTypeLabel}</td>
                      <td className="px-4 py-3">{inv.medical_center}</td>
                      <td className="px-4 py-3 text-slate-300">{formatJalali(jalaliStringToDate(inv.received_date))}</td>
                      <td className="px-4 py-3 text-slate-300">
                        {inv.sent_to_assessor_date ? formatJalali(jalaliStringToDate(inv.sent_to_assessor_date)) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-300">{formatJalali(deadline)}</div>
                        {eff !== 'completed' && (
                          <div className={`text-xs mt-0.5 ${remaining < 0 ? 'text-rose-400' : remaining <= WARNING_DAYS ? 'text-orange-400' : 'text-slate-500'}`}>
                            {remaining < 0
                              ? `${toPersianDigits(Math.abs(remaining))} روز تأخیر`
                              : `${toPersianDigits(remaining)} روز باقی‌مانده`}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {eff === 'completed' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs bg-emerald-500/15 text-emerald-300 border-emerald-400/30">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            تکمیل‌شده
                          </span>
                        ) : remaining < 0 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs bg-rose-500/15 text-rose-300 border-rose-400/30">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            دارای تأخیر ({toPersianDigits(Math.abs(remaining))} روز)
                          </span>
                        ) : remaining <= WARNING_DAYS ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs bg-orange-500/15 text-orange-300 border-orange-400/30">
                            <Timer className="w-3.5 h-3.5" />
                            نزدیک به سررسید ({toPersianDigits(remaining)} روز)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs bg-sky-500/15 text-sky-300 border-sky-400/30">
                            <Clock className="w-3.5 h-3.5" />
                            در بازه مهلت ({toPersianDigits(remaining)} روز)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {returnedInvoiceIds.has(inv.id) ? (
                          <span className="inline-block rounded-full border px-3 py-1 text-xs bg-rose-500/15 text-rose-300 border-rose-400/30">
                            دارای عودت
                          </span>
                        ) : (
                          <span className="inline-block rounded-full border px-3 py-1 text-xs bg-slate-500/15 text-slate-300 border-slate-400/30">
                            بدون عودت
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-full border px-3 py-1 text-xs ${POSITION_STYLES[position]}`}>
                          {POSITION_LABELS[position]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-slate-400 text-xs">
                          <Eye className="w-4 h-4" />
                          <ChevronLeft className="w-3 h-3" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

