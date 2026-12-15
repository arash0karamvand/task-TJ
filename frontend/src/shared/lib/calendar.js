import * as jalaali from 'jalaali-js';

import {
  GREGORIAN_MONTHS,
  JALALI_MONTHS,
  addDaysISO,
  faDigits,
  gregorianMonthInfo,
  jalaliMonthInfo,
  jalaliToISO,
  todayISO,
  weekdayIndex,
} from './date';

const pad = (value) => String(value).padStart(2, '0');

function buildCell(iso, primary) {
  const { jy, jm, jd } = jalaali.toJalaali(
    Number(iso.slice(0, 4)),
    Number(iso.slice(5, 7)),
    Number(iso.slice(8, 10)),
  );
  const gy = Number(iso.slice(0, 4));
  const gm = Number(iso.slice(5, 7));
  const gd = Number(iso.slice(8, 10));

  return {
    iso,
    jalali: { year: jy, month: jm, day: jd },
    gregorian: { year: gy, month: gm, day: gd },
    primaryDay: faDigits(primary === 'jalali' ? jd : gd),
    secondaryLabel:
      primary === 'jalali'
        ? `${faDigits(gd)} ${GREGORIAN_MONTHS[gm - 1]}`
        : `${faDigits(jd)} ${JALALI_MONTHS[jm - 1]}`,
    // Compact counterpart date for narrow mobile cells, e.g. «۱۴ م» / «۲۳ ش»
    counterpartDay: faDigits(primary === 'jalali' ? gd : jd),
    counterpartTag: primary === 'jalali' ? 'م' : 'ش',
    isToday: iso === todayISO(),
    isFriday: weekdayIndex(iso) === 6,
  };
}

/**
 * ماتریس هفته‌های یک ماه (شنبه‌شروع)؛ توابع کاملاً خالص.
 * calendar: 'jalali' | 'gregorian'
 */
export function buildMonthGrid(calendar, year, month) {
  const info = calendar === 'jalali' ? jalaliMonthInfo(year, month) : gregorianMonthInfo(year, month);
  const daysInMonth = info.length;
  const firstISO = info.start;
  const leading = weekdayIndex(firstISO);

  const cells = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(buildCell(addDaysISO(firstISO, day - 1), calendar));
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }

  return { ...info, weeks, firstISO, lastISO: info.end };
}

export function shiftMonth(calendar, year, month, delta) {
  if (calendar === 'jalali') {
    const total = year * 12 + (month - 1) + delta;
    return { year: Math.floor(total / 12), month: (total % 12) + 1 };
  }

  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

export function monthRange(calendar, year, month) {
  const info = calendar === 'jalali' ? jalaliMonthInfo(year, month) : gregorianMonthInfo(year, month);
  return { from: info.start, to: info.end };
}

export function isoForJalali(jy, jm, jd) {
  return jalaliToISO(jy, jm, jd);
}

export { pad };
