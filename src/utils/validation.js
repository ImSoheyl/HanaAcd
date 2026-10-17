/**
 * پورتِ مستقیمِ isValidNationalId_ و generateDefaultPassword_ از Manager.gs
 */

/** اعتبارسنجی کد ملی ایران (۱۰ رقمی + رقم کنترلی استاندارد) */
function isValidNationalId(code) {
  code = String(code || '').trim();
  if (!/^\d{10}$/.test(code)) return false;
  if (/^(\d)\1{9}$/.test(code)) return false;
  const check = parseInt(code.charAt(9), 10);
  let sum = 0;
  for (let i = 0; i < 9; i += 1) sum += parseInt(code.charAt(i), 10) * (10 - i);
  const remainder = sum % 11;
  return (remainder < 2 && check === remainder) || (remainder >= 2 && check === (11 - remainder));
}

/** رمزِ تصادفیِ ۱۰کاراکتری (بدونِ حروفِ مشابه مثل O/0 و l/1) — برای اسکریپت‌های نگهداری و حالتِ بدونِ نام‌کاربری. */
function generateRandomPassword() {
  const crypto = require('crypto');
  const pick = (set, n) => Array.from(crypto.randomBytes(n), (b) => set[b % set.length]).join('');
  const body = pick('abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', 6) + pick('23456789', 3) + pick('@#$%', 1);
  const chars = body.split('');
  for (let i = chars.length - 1; i > 0; i -= 1) { const j = crypto.randomInt(0, i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

/**
 * رمزِ اولیه = همان نام‌کاربری (کدِ ملی). امنیتِ این روش به اجبارِ تغییرِ رمز در اولین ورود تکیه دارد
 * (MustChangePassword=true + قفلِ سمتِ سرور در middleware/auth.js)، و changePassword اجازه نمی‌دهد
 * رمزِ جدید دوباره برابرِ نام‌کاربری باشد. اگر نام‌کاربری داده نشود، رمزِ تصادفی برمی‌گردد.
 */
function generateDefaultPassword(username) {
  const u = String(username == null ? '' : username).trim();
  return u || generateRandomPassword();
}

/** کدِ ملی → فقط ارقامِ انگلیسی؛ کدهای ۸–۹ رقمی (که صفرِ ابتدایشان افتاده) با صفر تا ۱۰ رقم پر می‌شوند. */
function normalizeNationalId(v) {
  let d = require('./jalali').normalizeDigits(String(v == null ? '' : v)).replace(/\D/g, '');
  if (d.length >= 8 && d.length < 10) d = d.padStart(10, '0');
  return d;
}
/** برای نمایش: اگر مقدارِ ذخیره‌شده عددیِ ۸–۱۰ رقمی است، با صفرهای ابتدایی برمی‌گردد؛ وگرنه همان مقدار. */
function displayNationalId(v) {
  const d = String(v == null ? '' : v).trim();
  return /^\d{8,10}$/.test(d) ? d.padStart(10, '0') : d;
}

module.exports = { normalizeNationalId, displayNationalId, isValidNationalId, generateDefaultPassword, generateRandomPassword };
