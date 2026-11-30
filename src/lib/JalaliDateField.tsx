import { useState, useRef, useEffect } from 'react';
import { CalendarDays, X } from 'lucide-react';
import JalaliCalendar from './JalaliCalendar';
import { formatJalali, jalaliStringToDate } from './jalali';

type Props = {
  label: string;
  value: string; // YYYY-MM-DD شمسی
  onChange: (v: string) => void;
  required?: boolean;
};

export default function JalaliDateField({ label, value, onChange, required }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <div ref={ref} className="relative" onClick={() => setOpen(false)}>
      <label className="block text-sm text-slate-300 mb-1.5">
        {label} {required && <span className="text-rose-400">*</span>}
      </label>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        className="glass-input w-full flex items-center justify-between text-right"
      >
        <span className={value ? 'text-slate-100' : 'text-slate-500'}>
          {value ? formatJalali(jalaliStringToDate(value)) : 'انتخاب تاریخ...'}
        </span>
        <span className="flex items-center gap-1.5">
          {value && (
            <span
              onClick={(e) => { e.stopPropagation(); onChange(''); }}
              className="p-1 rounded hover:bg-white/10 text-slate-500 hover:text-rose-400 transition"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <CalendarDays className="w-4 h-4 text-cyan-400" />
        </span>
      </button>
      {open && <JalaliCalendar value={value} onChange={onChange} onClose={() => setOpen(false)} />}
    </div>
  );
}
