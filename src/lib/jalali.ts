// تبدیل تاریخ میلادی به شمسی و ابزارهای مرتبط

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

const JALALI_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد',
  'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر',
  'دی', 'بهمن', 'اسفند',
];

import { toJalaali, toGregorian, jalaaliMonthLength } from 'jalaali-js';

// تبدیل میلادی به جلالی (پکیج استاندارد jalaali-js)
export function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const { jy, jm, jd } = toJalaali(gy, gm, gd);
  return [jy, jm, jd];
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  const { gy, gm, gd } = toGregorian(jy, jm, jd);
  return [gy, gm, gd];
}

export function jalaliMonthLengthOf(jy: number, jm: number): number {
  return jalaaliMonthLength(jy, jm);
}

// تاریخ شمسی به‌صورت رشته YYYY/MM/DD با ارقام فارسی
export function formatJalali(date: Date, withPersianDigits = true): string {
  const [jy, jm, jd] = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const s = `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
  return withPersianDigits ? toPersianDigits(s) : s;
}

export function formatJalaliLong(date: Date): string {
  const [jy, jm, jd] = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const weekday = new Intl.DateTimeFormat('fa-IR', { weekday: 'long' }).format(date);
  return `${weekday} ${toPersianDigits(jd)} ${JALALI_MONTHS[jm - 1]} ${toPersianDigits(jy)}`;
}

// رشته تاریخ شمسی YYYY-MM-DD را به Date میلادی تبدیل می‌کند
export function jalaliStringToDate(s: string): Date {
  const [jy, jm, jd] = s.split('-').map(Number);
  const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
  return new Date(gy, gm - 1, gd);
}

// افزودن N روز تقویمی به تاریخ شمسی (بدون خطای سال/ماه کبیسه)
export function addJalaliDays(jalaliStr: string, days: number): string {
  const [jy, jm, jd] = jalaliStr.split('-').map(Number);
  let day = jd + days;
  let month = jm;
  let year = jy;
  while (day > jalaaliMonthLength(year, month)) {
    day -= jalaaliMonthLength(year, month);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  while (day < 1) {
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    day += jalaaliMonthLength(year, month);
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Date میلادی را به رشته شمسی YYYY-MM-DD (برای ذخیره در دیتابیس) تبدیل می‌کند
export function dateToJalaliString(date: Date): string {
  const [jy, jm, jd] = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return `${jy}-${String(jm).padStart(2, '0')}-${String(jd).padStart(2, '0')}`;
}

// تعداد روز تقویمی بین دو تاریخ (تمام روزها شامل تعطیلات)
export function daysBetween(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.round((b - a) / 86400000);
}

export function formatAmount(amount: number): string {
  return toPersianDigits(new Intl.NumberFormat('en-US').format(amount));
}

export function formatRial(amount: number): string {
  return `${formatAmount(amount)} ریال`;
}

export const CATEGORY_LABELS: Record<string, string> = {
  contract_party: 'طرف قرارداد',
  non_contract_party: 'غیرطرف قرارداد',
  domain: 'حوزه',
};

export const STATUS_LABELS: Record<string, string> = {
  pending_review: 'در انتظار بررسی',
  in_review: 'در حال بررسی',
  completed: 'تکمیل‌شده',
  near_deadline: 'نزدیک به سررسید',
  overdue: 'معوق',
};
