import * as jalaali from 'jalaali-js';

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const pad = (value) => String(value).padStart(2, '0');

export const TEHRAN_TIMEZONE = 'Asia/Tehran';

export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export const GREGORIAN_MONTHS = [
  'ژانویه',
  'فوریه',
  'مارس',
  'آوریل',
  'مه',
  'ژوئن',
  'ژوئیه',
  'اوت',
  'سپتامبر',
  'اکتبر',
  'نوامبر',
  'دسامبر',
];

/** هفتهٔ ایرانی از شنبه شروع می‌شود. */
export const WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

export const WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

export const faDigits = (value) => String(value ?? '').replace(/[0-9]/g, (digit) => FA_DIGITS[Number(digit)]);

export function parseISO(iso) {
  const [year, month, day] = String(iso).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function toISO(date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

const tehranFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TEHRAN_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function todayISO(date = new Date()) {
  const parts = Object.fromEntries(tehranFormatter.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function tomorrowISO(date = new Date()) {
  return addDaysISO(todayISO(date), 1);
}

export function addDaysISO(iso, days) {
  const date = parseISO(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toISO(date);
}

/** تعداد روز از مبدأ تا مقصد؛ مثبت یعنی مقصد در آینده. */
export function diffDays(fromISO, toISOValue) {
  return Math.round((parseISO(toISOValue) - parseISO(fromISO)) / 86_400_000);
}

export function jalaliToISO(jy, jm, jd) {
  const { gy, gm, gd } = jalaali.toGregorian(jy, jm, jd);
  return `${gy}-${pad(gm)}-${pad(gd)}`;
}

export function jalaliOf(iso) {
  const [gy, gm, gd] = String(iso).split('-').map(Number);
  const { jy, jm, jd } = jalaali.toJalaali(gy, gm, gd);
  return { jy, jm, jd };
}

export function gregorianOf(iso) {
  const [gy, gm, gd] = String(iso).split('-').map(Number);
  return { gy, gm, gd };
}

export function formatJalali(iso, { withYear = true } = {}) {
  if (!iso) return '';
  const { jy, jm, jd } = jalaliOf(iso);
  return withYear
    ? `${faDigits(jd)} ${JALALI_MONTHS[jm - 1]} ${faDigits(jy)}`
    : `${faDigits(jd)} ${JALALI_MONTHS[jm - 1]}`;
}

export function formatJalaliNumeric(iso) {
  if (!iso) return '';
  const { jy, jm, jd } = jalaliOf(iso);
  return faDigits(`${jy}/${pad(jm)}/${pad(jd)}`);
}

export function formatGregorian(iso, { withYear = true } = {}) {
  if (!iso) return '';
  const { gy, gm, gd } = gregorianOf(iso);
  return withYear
    ? `${faDigits(gd)} ${GREGORIAN_MONTHS[gm - 1]} ${faDigits(gy)}`
    : `${faDigits(gd)} ${GREGORIAN_MONTHS[gm - 1]}`;
}

export function formatGregorianNumeric(iso) {
  if (!iso) return '';
  return faDigits(iso);
}

/** «۲۳ آذر ۱۴۰۵ · ۱۴ دسامبر ۲۰۲۶» */
export function formatDualDate(iso, separator = ' · ') {
  if (!iso) return '';
  return `${formatJalali(iso)}${separator}${formatGregorian(iso)}`;
}

/** «۲۳ آذر · 2026-12-14» */
export function formatDualShort(iso) {
  if (!iso) return '';
  return `${formatJalali(iso, { withYear: false })} · ${faDigits(iso)}`;
}

export function weekdayIndex(iso) {
  return (parseISO(iso).getUTCDay() + 1) % 7;
}

export function weekdayName(iso) {
  return WEEKDAYS[weekdayIndex(iso)];
}

export function formatTime(time) {
  if (!time) return '';
  const [hour, minute] = String(time).split(':');
  return faDigits(`${pad(hour)}:${pad(minute ?? '00')}`);
}

const tehranClockFormatter = new Intl.DateTimeFormat('fa-IR', {
  timeZone: TEHRAN_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
});

const tehranDateFormatter = new Intl.DateTimeFormat('fa-IR', {
  timeZone: TEHRAN_TIMEZONE,
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

/** «۲۳ آذر ۱۴۰۵ · ۱۴ دسامبر ۲۰۲۶ · ۱۵:۳۰» از یک timestamp ISO (شمسی + میلادی + ساعت) */
export function formatMoment(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const iso = todayISO(date);
  return `${formatJalali(iso)} · ${formatGregorian(iso)} · ${tehranClockFormatter.format(date)}`;
}

export function tehranTime(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return tehranClockFormatter.format(date);
}

export function isToday(iso) {
  return iso === todayISO();
}

export function isTomorrow(iso) {
  return iso === tomorrowISO();
}

export function relativeDueLabel(iso) {
  if (!iso) return { text: 'بدون سررسید', tone: 'gray', days: null };

  const days = diffDays(todayISO(), iso);
  if (days === 0) return { text: 'امروز', tone: 'blue', days };
  if (days === 1) return { text: 'فردا', tone: 'gold', days };
  if (days === -1) return { text: 'دیروز', tone: 'danger', days };
  if (days > 1) return { text: `${faDigits(days)} روز آینده`, tone: 'gray', days };
  return { text: `${faDigits(Math.abs(days))} روز پیش`, tone: 'danger', days };
}

export function formatJalaliMonth(jy, jm) {
  return `${JALALI_MONTHS[jm - 1]} ${faDigits(jy)}`;
}

export function formatGregorianMonth(gy, gm) {
  return `${GREGORIAN_MONTHS[gm - 1]} ${faDigits(gy)}`;
}

export function jalaliMonthInfo(jy, jm) {
  const length = jalaali.jalaaliMonthLength(jy, jm);
  const startGregorian = jalaali.toGregorian(jy, jm, 1);
  const endGregorian = jalaali.toGregorian(jy, jm, length);
  const gregorianLabel =
    startGregorian.gm === endGregorian.gm
      ? formatGregorianMonth(endGregorian.gy, endGregorian.gm)
      : `${GREGORIAN_MONTHS[startGregorian.gm - 1]} – ${GREGORIAN_MONTHS[endGregorian.gm - 1]} ${faDigits(endGregorian.gy)}`;

  return {
    calendar: 'jalali',
    year: jy,
    month: jm,
    length,
    title: formatJalaliMonth(jy, jm),
    subtitle: gregorianLabel,
    start: jalaliToISO(jy, jm, 1),
    end: jalaliToISO(jy, jm, length),
  };
}

export function gregorianMonthInfo(gy, gm) {
  const length = new Date(Date.UTC(gy, gm, 0)).getUTCDate();
  const start = `${gy}-${pad(gm)}-01`;
  const end = `${gy}-${pad(gm)}-${pad(length)}`;
  const startJalali = jalaliOf(start);
  const endJalali = jalaliOf(end);
  const jalaliLabel =
    startJalali.jm === endJalali.jm
      ? formatJalaliMonth(endJalali.jy, endJalali.jm)
      : `${JALALI_MONTHS[startJalali.jm - 1]} – ${JALALI_MONTHS[endJalali.jm - 1]} ${faDigits(endJalali.jy)}`;

  return {
    calendar: 'gregorian',
    year: gy,
    month: gm,
    length,
    title: formatGregorianMonth(gy, gm),
    subtitle: jalaliLabel,
    start,
    end,
  };
}

export function currentJalali(date = new Date()) {
  return jalaliOf(todayISO(date));
}

export function currentGregorian(date = new Date()) {
  return gregorianOf(todayISO(date));
}

export function dueDateTone(task) {
  if (!task?.due_date || task.status === 'done' || task.status === 'canceled') return 'gray';
  const days = diffDays(todayISO(), task.due_date);
  if (days < 0) return 'danger';
  if (days === 0) return 'amber';
  if (days === 1) return 'gold';
  return 'gray';
}
