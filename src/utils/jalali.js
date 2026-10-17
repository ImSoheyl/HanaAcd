/**
 * ==================================================
 *  ابزار تاریخ جلالی (شمسی) ↔ میلادی
 * ==================================================
 * پورتِ مستقیمِ همان الگوریتمِ استاندارد jalaali-js که در Finance.gs و
 * Common.gs استفاده شده بود (financeJalCal_/financeG2d_/financeJ2d_/
 * financeD2g_/gregorianToJalali_). چون هیچ‌کدام از این الگوریتم‌ها به
 * چیزی مخصوصِ Google Apps Script وابسته نبودند، عیناً به Node.js منتقل
 * شده‌اند تا محاسبه‌ی سررسیدِ اقساط، فرمتِ تاریخ‌های نمایشی و... دقیقاً
 * همان نتیجه‌ی قبلی را بدهد.
 */

function div(a, b) { return Math.trunc(a / b); }
function mod(a, b) { return a - Math.trunc(a / b) * b; }

const BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];

function jalCal(jy) {
  const bl = BREAKS.length;
  let gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  let jm, jump, n, i;
  if (jy < jp || jy >= BREAKS[bl - 1]) throw new Error('سال جلالی خارج از محدوده‌ی پشتیبانی‌شده است.');
  for (i = 1; i < bl; i += 1) {
    jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  return { leap, gy, march };
}

function g2d(gy, gm, gd) {
  let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4)
    + div(153 * mod(gm + 9, 12) + 2, 5)
    + gd - 34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy, jm, jd) {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn) {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  let jm, jd;
  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

/** میلادی (gy,gm,gd) → جلالی {jy,jm,jd} */
function toJalaali(gy, gm, gd) {
  return d2j(g2d(gy, gm, gd));
}

/** جلالی (jy,jm,jd) → میلادی {gy,gm,gd} */
function toGregorian(jy, jm, jd) {
  return d2g(j2d(jy, jm, jd));
}

/** طول واقعی یک ماه جلالی (۲۹/۳۰/۳۱ روز) */
function jalaliMonthLength(jy, jm) {
  const d1 = j2d(jy, jm, 1);
  const d2 = (jm < 12) ? j2d(jy, jm + 1, 1) : j2d(jy + 1, 1, 1);
  return d2 - d1;
}

/**
 * n ماهِ *جلالی* (نه میلادی) به یک Date اضافه می‌کند، با رعایتِ صحیحِ
 * طولِ واقعیِ ماهِ مقصد (clamp روز به آخرِ ماه در صورتِ لزوم). خروجی یک
 * Date میلادیِ جدید است — دقیقاً معادلِ addMonthsToDate_ در Installments.gs.
 */
function addJalaliMonths(date, months) {
  const j = toJalaali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const totalMonths = (j.jm - 1) + months;
  const jy2 = j.jy + Math.floor(totalMonths / 12);
  const jm2 = ((totalMonths % 12) + 12) % 12 + 1;
  const jd2 = Math.min(j.jd, jalaliMonthLength(jy2, jm2));
  const g = toGregorian(jy2, jm2, jd2);
  return new Date(g.gy, g.gm - 1, g.gd);
}

/**
 * رشته‌ی تاریخ جلالی مثل «1404/4/1»، «1404-04-01» یا با ارقام فارسی را به
 * Date میلادی تبدیل می‌کند. اگر ورودی خالی/نامعتبر باشد null برمی‌گرداند.
 */
function jalaliStrToDate(str) {
  if (!str) return null;
  const normalized = String(str).trim()
    .replace(/[۰-۹]/g, (ch) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(ch))
    .replace(/[٠-٩]/g, (ch) => '٠١٢٣٤٥٦٧٨٩'.indexOf(ch))
    .replace(/-/g, '/');
  const parts = normalized.split('/').map((p) => p.trim());
  if (parts.length !== 3) return null;
  const jy = parseInt(parts[0], 10);
  const jm = parseInt(parts[1], 10);
  const jd = parseInt(parts[2], 10);
  if (!jy || !jm || !jd || jm < 1 || jm > 12 || jd < 1 || jd > 31) return null;
  try {
    const g = toGregorian(jy, jm, jd);
    const date = new Date(g.gy, g.gm - 1, g.gd);
    return Number.isNaN(date.getTime()) ? null : date;
  } catch (err) {
    return null;
  }
}

/**
 * ورودیِ تاریخِ فرم (رشته‌ی جلالی) را به Date میلادی برای ذخیره تبدیل می‌کند.
 * defaultToToday=true → اگر خالی/نامعتبر بود امروز جایگزین می‌شود.
 * defaultToToday=false → اگر خالی/نامعتبر بود رشته‌ی خالی برمی‌گردد.
 */
function parseFinanceDate(str, defaultToToday) {
  const d = parseAnyDate(str);
  if (d) return d;
  return defaultToToday ? new Date() : '';
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
function toPersianDigits(input) {
  return String(input).replace(/[0-9]/g, (d) => PERSIAN_DIGITS[+d]);
}

const JALALI_MONTH_NAMES = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

/** تاریخ را به شکل «۲۳ مرداد ۱۴۰۵» برمی‌گرداند (برای نمایش/PDF) */
function formatJalaliLongDate(date) {
  const d = (date instanceof Date) ? date : new Date(date);
  const j = toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return `${toPersianDigits(j.jd)} ${JALALI_MONTH_NAMES[j.jm - 1]} ${toPersianDigits(j.jy)}`;
}

/** مقدار تاریخِ ذخیره‌شده (Date یا رشته) را به «yyyy/M/d» میلادی برای کلاینت تبدیل می‌کند */
function dateToClientStr(val) {
  if (!val) return '';
  const d = (val instanceof Date) ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}


/* ==================================================================
 *  کمک‌کننده‌های تاریخِ شمسی — تمامِ نمایش و محاسباتِ تاریخیِ سامانه از این‌جا می‌گذرد
 *  (اصلِ ذخیره‌سازی همچنان ISO میلادی است تا داده‌ی قبلی سالم بماند؛ ستون‌های
 *  «…J» در دیتابیس به‌صورتِ خودکار نسخه‌ی شمسیِ همان تاریخ را نگه می‌دارند.)
 * ================================================================== */
const pad2 = (n) => String(n).padStart(2, '0');

/** ارقامِ فارسی/عربی → لاتین */
function normalizeDigits(input) {
  return String(input == null ? '' : input)
    .replace(/[۰-۹]/g, (ch) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(ch))
    .replace(/[٠-٩]/g, (ch) => '٠١٢٣٤٥٦٧٨٩'.indexOf(ch));
}

/** شروعِ روز (۰۰:۰۰ محلی) */
function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

/**
 * هر ورودیِ تاریخ را به Date برمی‌گرداند: Date، عدد (ms)، رشته‌ی شمسی («۱۴۰۵/۰۷/۱۵»)،
 * رشته‌ی میلادیِ «2026-09-21» یا ISO کامل. ورودیِ نامعتبر → null.
 * سال < ۱۷۰۰ شمسی فرض می‌شود.
 */
function parseAnyDate(val) {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  if (typeof val === 'number') { const d = new Date(val); return Number.isNaN(d.getTime()) ? null : d; }
  const s = normalizeDigits(val).trim();
  const m = s.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})(?:$|[T\s])/);
  if (m) {
    const y = Number(m[1]); const mo = Number(m[2]); const da = Number(m[3]);
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return null;
    if (y < 1700) {
      if (da > jalaliMonthLengthSafe(y, mo)) return null;
      try { const g = toGregorian(y, mo, da); return new Date(g.gy, g.gm - 1, g.gd); } catch (e) { return null; }
    }
    if (/^\d{4}[/\-.]\d{1,2}[/\-.]\d{1,2}$/.test(s)) return new Date(y, mo - 1, da); // فقط تاریخ → نیمه‌شبِ محلی
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
function jalaliMonthLengthSafe(jy, jm) { try { return jalaliMonthLength(jy, jm); } catch (e) { return 31; } }

/** Date/رشته → {jy,jm,jd} یا null */
function toJ(val) {
  const d = parseAnyDate(val); if (!d) return null;
  try { return toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate()); } catch (e) { return null; }
}
/** «1405/07/15» با ارقامِ لاتین (مناسبِ ذخیره، مرتب‌سازیِ الفبایی و مقایسه) — ورودیِ نامعتبر → '' */
function jstr(val) { const j = toJ(val); return j ? `${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}` : ''; }
/** «۱۴۰۵/۰۷/۱۵» با ارقامِ فارسی (برای نمایش) */
function jshow(val) { const s = jstr(val); return s ? toPersianDigits(s) : ''; }
/** «۱۵ مهر ۱۴۰۵» */
function jlong(val) { const j = toJ(val); return j ? `${toPersianDigits(j.jd)} ${JALALI_MONTH_NAMES[j.jm - 1]} ${toPersianDigits(j.jy)}` : ''; }
/** کلیدِ ماهِ شمسی: «1405/07» */
function jmonthKey(val) { const j = toJ(val); return j ? `${j.jy}/${pad2(j.jm)}` : ''; }
/** «مهر ۱۴۰۵» از کلیدِ ماه */
function jmonthLabel(key) {
  const m = String(key || '').match(/^(\d{4})\/(\d{1,2})$/); if (!m) return '';
  return `${JALALI_MONTH_NAMES[Number(m[2]) - 1] || ''} ${toPersianDigits(m[1])}`;
}
function currentJMonthKey() { return jmonthKey(new Date()); }
/** n کلیدِ ماهِ شمسیِ آخر (قدیمی‌تر اول)، منتهی به ماهِ جاری */
function lastJMonthKeys(n) {
  const now = toJ(new Date()); const out = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    let m = now.jm - i; let y = now.jy;
    while (m < 1) { m += 12; y -= 1; }
    out.push(`${y}/${pad2(m)}`);
  }
  return out;
}
/** بازه‌ی [from,to] ماهِ شمسی (هر دو نیمه‌شبِ محلی، to شاملِ آخرین روز) */
function jmonthRange(key) {
  const m = String(key || '').match(/^(\d{4})\/(\d{1,2})$/); if (!m) return null;
  const jy = Number(m[1]); const jm = Number(m[2]);
  const f = toGregorian(jy, jm, 1); const t = toGregorian(jy, jm, jalaliMonthLength(jy, jm));
  return { from: new Date(f.gy, f.gm - 1, f.gd), to: new Date(t.gy, t.gm - 1, t.gd) };
}
/** اختلافِ روزِ تقویمی (b − a) — مثبت یعنی b بعد از a */
function daysBetween(a, b) {
  const da = parseAnyDate(a); const db2 = parseAnyDate(b); if (!da || !db2) return 0;
  return Math.round((Date.UTC(db2.getFullYear(), db2.getMonth(), db2.getDate()) - Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000);
}
/** ISO کاملِ نیمه‌شبِ محلیِ تاریخ — برای ذخیره؛ نامعتبر → '' */
function toIsoDay(val) { const d = parseAnyDate(val); return d ? startOfDay(d).toISOString() : ''; }
/** سنِ شمسی: «۴ سال و ۳ ماه» */
function ageText(birth, ref) {
  const b = toJ(birth); const r = toJ(ref || new Date()); if (!b || !r) return '';
  let y = r.jy - b.jy; let m = r.jm - b.jm; if (r.jd < b.jd) m -= 1; if (m < 0) { y -= 1; m += 12; }
  if (y < 0) return '';
  return y ? `${toPersianDigits(y)} سال${m ? ` و ${toPersianDigits(m)} ماه` : ''}` : `${toPersianDigits(m)} ماه`;
}
/** ماهِ شمسیِ «n ماه بعد» از تاریخ — همان addJalaliMonths ولی با ورودیِ عمومی */
function addJMonths(val, n) { const d = parseAnyDate(val); return d ? addJalaliMonths(d, n) : null; }

module.exports = {
  normalizeDigits, startOfDay, parseAnyDate, toJ, jstr, jshow, jlong, jmonthKey, jmonthLabel, currentJMonthKey, lastJMonthKeys,
  jmonthRange, daysBetween, toIsoDay, ageText, addJMonths, JALALI_MONTH_NAMES,
  toJalaali,
  toGregorian,
  jalaliMonthLength,
  addJalaliMonths,
  jalaliStrToDate,
  parseFinanceDate,
  toPersianDigits,
  formatJalaliLongDate,
  dateToClientStr
};
