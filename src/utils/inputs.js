/** اعتبارسنجی‌های مشترکِ ورودی (ممیزی ۱۴۰۵/۰۷) */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** رشته‌ی تاریخِ YYYY-MM-DD که واقعاً یک تاریخِ تقویمی باشد (نه 2026-13-45 و نه متنِ دلخواه) */
function isIsoDate(v) {
  if (typeof v !== 'string' || !ISO_DATE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** رشته‌ی trim‌شده با سقفِ طول؛ ورودیِ غیررشته‌ای → '' */
function clampStr(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

/**
 * مرجعِ تصویر فقط یکی از این‌ها باشد: مسیرِ داخلیِ /uploads/… یا data:image/(png|jpeg|webp|gif);base64
 * (جلوگیری از ذخیره‌ی آدرسِ بیرونی/‌javascript: که بعداً در <img src> یا CSS url() رندر می‌شود)
 */
function safeImageRef(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  if (!s) return '';
  if (/^\/uploads\/[\w\-./]+$/.test(s) && !s.includes('..')) return s;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 3 * 1024 * 1024) return s;
  return '';
}

const MAX_MONEY = 100000000000; // ۱۰۰ میلیارد تومان؛ سقفِ عقلانی برای یک ردیفِ مالیِ مدرسه
const FA_DIGITS = { '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9', '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };
/**
 * مبلغِ صحیحِ مثبت (۱ … ۱۰۰ میلیارد) یا null. Infinity/NaN/۱e300/آبجکت/آرایه رد می‌شوند.
 * قبلاً `Number(x) > 0` کافی بود → Infinity در Payments می‌نشست (JSON آن را null می‌کرد و جمعِ بدهی/پرداخت NaN می‌شد).
 */
function parseMoney(v, { allowZero = false } = {}) {
  if (typeof v === 'string') v = v.replace(/[۰-۹٠-٩]/g, (d) => FA_DIGITS[d]).replace(/[,٬،\s]/g, '');
  else if (typeof v !== 'number') return null;
  if (v === '' || v === null) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n);
  if (r < 0 || r > MAX_MONEY || (r === 0 && !allowZero)) return null;
  return r;
}

module.exports = { isIsoDate, clampStr, safeImageRef, parseMoney, MAX_MONEY };
