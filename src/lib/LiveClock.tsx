import { useEffect, useState } from 'react';
import { formatJalaliLong, toPersianDigits } from './jalali';

export function LiveClock() {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const time = toPersianDigits(
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(
      now.getSeconds()
    ).padStart(2, '0')}`
  );

  return (
    <div className="text-left">
      <div className="text-2xl font-bold text-cyan-300 tabular-nums tracking-wider">{time}</div>
      <div className="text-xs text-slate-400 mt-1">{formatJalaliLong(now)}</div>
    </div>
  );
}
