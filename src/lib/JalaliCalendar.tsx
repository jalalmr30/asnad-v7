import { useMemo, useState } from 'react';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import { gregorianToJalali, jalaliToGregorian, toPersianDigits, jalaliMonthLengthOf } from './jalali';

const JALALI_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد',
  'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر',
  'دی', 'بهمن', 'اسفند',
];

const WEEKDAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

type Props = {
  value: string; // قالب YYYY-MM-DD شمسی
  onChange: (jalali: string) => void;
  onClose: () => void;
};

export default function JalaliCalendar({ value, onChange, onClose }: Props) {
  const today = new Date();
  const [ty, tm, td] = gregorianToJalali(today.getFullYear(), today.getMonth() + 1, today.getDate());

  const initial = value ? value.split('-').map(Number) : [ty, tm, td];
  const [year, setYear] = useState(initial[0]);
  const [month, setMonth] = useState(initial[1]);

  const cells = useMemo(() => {
    const firstDay = jalaliToGregorian(year, month, 1);
    const [gy, gm, gd] = firstDay;
    const date = new Date(gy, gm - 1, gd);
    // شنبه = ستون اول
    let startCol = date.getDay() + 1; // یکشنبه=0 -> شنبه=1
    if (startCol === 7) startCol = 0; // جمعه
    const length = jalaliMonthLengthOf(year, month);
    const arr: (number | null)[] = Array(startCol).fill(null);
    for (let d = 1; d <= length; d++) arr.push(d);
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [year, month]);

  function prevMonth() {
    if (month === 1) { setMonth(12); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
  }

  function nextMonth() {
    if (month === 12) { setMonth(1); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
  }

  function select(d: number) {
    onChange(`${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    onClose();
  }

  return (
    <div className="absolute z-30 mt-2 right-0 glass bg-slate-900/95 p-4 w-72 shadow-2xl" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between mb-3">
        <button type="button" onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 transition">
          <ChevronRight className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-1.5">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-400/50 cursor-pointer"
          >
            {JALALI_MONTHS.map((m, i) => (
              <option key={m} value={i + 1} className="bg-slate-900">{m}</option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-400/50 cursor-pointer"
          >
            {Array.from({ length: 21 }, (_, i) => ty - 10 + i).map((y) => (
              <option key={y} value={y} className="bg-slate-900">{toPersianDigits(y)}</option>
            ))}
          </select>
        </div>
        <button type="button" onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 transition">
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-slate-500 mb-1">
        {WEEKDAYS.map((w) => <div key={w}>{w}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => (
          <button
            type="button"
            key={i}
            disabled={!d}
            onClick={() => d && select(d)}
            className={`h-8 rounded-lg text-sm transition ${
              d ? 'hover:bg-cyan-500/20 text-slate-200' : 'pointer-events-none'
            } ${
              d === td && month === tm && year === ty
                ? 'ring-1 ring-cyan-400/50'
                : ''
            } ${
              value === `${year}-${String(month).padStart(2, '0')}-${String(d ?? 0).padStart(2, '0')}`
                ? 'bg-cyan-500/30 text-cyan-100'
                : ''
            }`}
          >
            {d ? toPersianDigits(d) : ''}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => select(td)} className="btn-ghost w-full mt-3 text-xs">
        امروز ({toPersianDigits(td)} {JALALI_MONTHS[tm - 1]})
      </button>
    </div>
  );
}
